"""Prepare Italy's sea, inland water, and roads from Natural Earth at 1:10m."""

import argparse
import io
import json
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile

import shapefile
from pyproj import Transformer
from shapely import STRtree, make_valid, set_precision, transform, union_all
from shapely.geometry import MultiLineString, box, mapping, shape


FOLDER = Path(__file__).resolve().parents[1] / "public" / "data" / "italia"
SOURCE = "https://naturalearth.s3.amazonaws.com/10m_"
ATTRIBUTION = "Natural Earth 1:10m · dominio público"


def load_features(layer):
    return json.loads((FOLDER / f"{layer}.geojson").read_bytes())["features"]


def read_layer(name, theme, bounds, source_dir):
    stem = f"ne_10m_{name}"
    filename = stem + ".zip"
    data = (source_dir / filename).read_bytes() if source_dir else check_output([
        "curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "120", f"{SOURCE}{theme}/{filename}",
    ])
    with ZipFile(io.BytesIO(data)) as archive:
        with shapefile.Reader(shp=archive.open(stem + ".shp"), dbf=archive.open(stem + ".dbf"), encoding="utf-8") as reader:
            if name == "roads":
                return [shape(row.shape.__geo_interface__) for row in reader.iterShapeRecords(fields=["featurecla"], bbox=bounds)
                        if row.record["featurecla"] == "Road"]
            return [make_valid(shape(geometry.__geo_interface__)) for geometry in reader.iterShapes(bbox=bounds)]


def parts(geometry, kind):
    if not geometry.is_empty:
        if geometry.geom_type == kind:
            yield geometry
        elif geometry.geom_type in {f"Multi{kind}", "GeometryCollection"}:
            for part in geometry.geoms:
                yield from parts(part, kind)


def feature(geometry, **properties):
    return {"type": "Feature", "geometry": mapping(geometry), "properties": properties}


def collection(features):
    return {"type": "FeatureCollection", "attribution": ATTRIBUTION, "features": features}


def water_collection(geometry):
    polygons = set_precision(union_all(list(parts(geometry, "Polygon"))), 1e-6)
    if polygons.is_empty or not polygons.is_valid:
        raise ValueError("La capa italiana de agua está vacía o es inválida.")
    return collection([feature(polygons, stroke=False)])


def write_json(name, data):
    (FOLDER / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Usar los archivos ZIP de Natural Earth guardados en esta carpeta.")
    source_dir = parser.parse_args().source_dir
    regions = [(f["properties"]["id"], shape(f["geometry"])) for f in load_features("barrios")]
    provinces = [(f["properties"]["id"], shape(f["geometry"])) for f in load_features("provincias")]
    territory = union_all([geometry for _, geometry in regions])
    west, south, east, north = territory.bounds
    window = box(west - 11, south - 6, east + 11, north + 6)

    ocean = read_layer("ocean", "physical", window.bounds, source_dir)
    sea = union_all([geometry.intersection(window) for geometry in ocean])
    sea = sea.simplify(0.00035, preserve_topology=True).difference(territory)
    lakes = read_layer("lakes", "physical", territory.bounds, source_dir)
    lakes += read_layer("lakes_europe", "physical", territory.bounds, source_dir)
    inland = union_all([geometry.intersection(territory) for geometry in lakes])

    to_meters = Transformer.from_crs(4326, 32632, always_xy=True).transform
    to_wgs84 = Transformer.from_crs(32632, 4326, always_xy=True).transform
    seafront = make_valid(transform(sea, to_meters, interleaved=False))
    margins = {}
    for code, geometry in regions + provinces:
        projected = transform(geometry, to_meters, interleaved=False)
        if projected.distance(seafront) <= 1200:
            margin = projected.buffer(3000).intersection(seafront)
            if not margin.is_empty:
                margins[code] = [round(value, 6) for value in transform(margin, to_wgs84, interleaved=False).bounds]

    road_tree = STRtree(read_layer("roads", "cultural", territory.bounds, source_dir))
    roads = []
    for code, geometry in regions:
        candidates = road_tree.geometries[road_tree.query(geometry, predicate="intersects")]
        segments = [line for road in candidates for line in parts(road.intersection(geometry), "LineString")]
        if not segments:
            raise ValueError(f"No se encontraron carreteras en la región {code}.")
        roads.append(feature(set_precision(MultiLineString(segments), 1e-6), major=True, regionCode=code))

    write_json("agua.geojson", water_collection(inland))
    write_json("costa.json", {"boundsByNeighborhood": margins, "sea": water_collection(sea)})
    write_json("calles.geojson", collection(roads))
    print(f"Italia: carreteras en {len(roads)} regiones y margen de mar en {len(margins)} unidades costeras.")


if __name__ == "__main__":
    main()
