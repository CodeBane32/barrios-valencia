"""Prepare national sea, inland water, and roads from Natural Earth at 1:10m."""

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


ROOT = Path(__file__).resolve().parents[1] / "public" / "data"
PROJECTED_CRS = {"espana": 32629, "italia": 32632}
SOURCE = "https://naturalearth.s3.amazonaws.com/10m_"
ATTRIBUTION = "Natural Earth 1:10m · dominio público"


def load_features(folder, layer):
    return json.loads((folder / f"{layer}.geojson").read_bytes())["features"]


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
        raise ValueError("La capa de agua está vacía o es inválida.")
    return collection([feature(polygons, stroke=False)])


def write_json(folder, name, data):
    (folder / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def main(default_country=None):
    parser = argparse.ArgumentParser(description=__doc__)
    if default_country is None:
        parser.add_argument("country", choices=PROJECTED_CRS)
    parser.add_argument("--source-dir", type=Path, help="Usar los archivos ZIP de Natural Earth guardados en esta carpeta.")
    args = parser.parse_args()
    country = default_country or args.country
    source_dir = args.source_dir
    folder = ROOT / country
    regions = [(f["properties"]["id"], shape(f["geometry"])) for f in load_features(folder, "barrios")]
    provinces = [(f["properties"]["id"], shape(f["geometry"])) for f in load_features(folder, "provincias")]
    territory = union_all([geometry for _, geometry in regions])
    west, south, east, north = territory.bounds
    window = box(west - 11, south - 6, east + 11, north + 6)

    ocean = read_layer("ocean", "physical", window.bounds, source_dir)
    sea = union_all([geometry.intersection(window) for geometry in ocean])
    sea = sea.simplify(0.00035, preserve_topology=True).difference(territory)
    lakes = read_layer("lakes", "physical", territory.bounds, source_dir)
    lakes += read_layer("lakes_europe", "physical", territory.bounds, source_dir)
    inland = union_all([geometry.intersection(territory) for geometry in lakes])

    crs = PROJECTED_CRS[country]
    to_meters = Transformer.from_crs(4326, crs, always_xy=True).transform
    to_wgs84 = Transformer.from_crs(crs, 4326, always_xy=True).transform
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
        if segments:
            roads.append(feature(set_precision(MultiLineString(segments), 1e-6), major=True, regionCode=code))
    if not roads:
        raise ValueError(f"No se encontraron carreteras para {country}.")

    write_json(folder, "agua.geojson", water_collection(inland))
    write_json(folder, "costa.json", {"boundsByNeighborhood": margins, "sea": water_collection(sea)})
    write_json(folder, "calles.geojson", collection(roads))
    print(f"{country}: carreteras en {len(roads)} regiones y margen de mar en {len(margins)} unidades costeras.")


if __name__ == "__main__":
    main()
