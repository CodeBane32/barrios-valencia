"""Generate València's water overlay from the municipal garden and CHJ downloads."""

import argparse
import json
from pathlib import Path
from zipfile import ZipFile

import shapefile
from pyproj import CRS, Transformer
from shapely import get_parts, make_valid, transform, union_all
from shapely.geometry import mapping, shape


def reproject(geometry, source, destination):
    converter = Transformer.from_crs(source, destination, always_xy=True)
    return transform(geometry, converter.transform, interleaved=False)


def old_channel(garden_file):
    sections = json.loads(garden_file.read_text(encoding="utf-8"))["features"]
    parts = [
        reproject(shape(feature["geometry"]), 4326, 25830)
        for feature in sections
        if feature["properties"]["nombre"].startswith("JARDIN DEL TURIA (TRAMO ")
    ]
    if not parts:
        raise ValueError("No se encontraron tramos del Jardí del Túria.")

    garden = union_all(parts)
    # Close small gaps and dissolve shared boundaries between the park sections.
    connected = garden.union(garden.buffer(10).buffer(-10))
    return connected.simplify(0.75, preserve_topology=True)


def chj_geometry(archive_file, layer, code):
    with ZipFile(archive_file) as archive:
        path = next(name[:-4] for name in archive.namelist()
                    if name.startswith(layer) and name.endswith(".shp"))
        source_crs = CRS.from_wkt(archive.read(path + ".prj").decode())
        with shapefile.Reader(shp=archive.open(path + ".shp"),
                              shx=archive.open(path + ".shx"),
                              dbf=archive.open(path + ".dbf"),
                              encoding="utf-8") as reader:
            parts = [
                shape(item.shape.__geo_interface__)
                for item in reader.iterShapeRecords(fields=["CodMasaAgu"])
                if item.record["CodMasaAgu"] == code
            ]
    if not parts:
        raise ValueError(f"No se encontró la masa de agua {code}.")

    return reproject(union_all(parts), source_crs, 25830)


def new_channel(archive_file):
    axis = chj_geometry(archive_file, "F2333C1045_", "15-19")
    # The municipal plan describes a nominal channel width of 200 m.
    return axis.buffer(100, cap_style="flat").simplify(2, preserve_topology=True)


def neighborhood_territory(neighborhoods_file):
    features = json.loads(neighborhoods_file.read_text(encoding="utf-8"))["features"]
    return union_all([
        make_valid(reproject(shape(item["geometry"]), 4326, 3857))
        for item in features
    ])


def clip_to_neighborhoods(geometry, territory):
    # Clip in the same projection Leaflet uses to draw the neighborhood edges.
    clipped = reproject(geometry, 25830, 3857).intersection(territory)
    if clipped.geom_type == "GeometryCollection":
        clipped = union_all([
            part for part in get_parts(clipped)
            if part.geom_type in {"Polygon", "MultiPolygon"}
        ])
    return reproject(clipped, 3857, 4326)


def feature(kind, geometry, source):
    if geometry.is_empty or not geometry.is_valid or geometry.geom_type not in {"Polygon", "MultiPolygon"}:
        raise ValueError(f"La capa {kind} debe tener una geometría poligonal válida.")
    return {
        "type": "Feature",
        "properties": {"tipo": kind, "origen": source, "stroke": kind == "antiguo"},
        "geometry": mapping(geometry),
    }


def write_overlay(destination, features):
    destination.write_text(
        '{"type":"FeatureCollection","features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("garden", type=Path)
    parser.add_argument("chj_zip", type=Path)
    arguments = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    territory = neighborhood_territory(root / "public/data/valencia/barrios.geojson")
    ancient = reproject(old_channel(arguments.garden), 25830, 4326)
    modern = clip_to_neighborhoods(new_channel(arguments.chj_zip), territory)
    lagoon = clip_to_neighborhoods(chj_geometry(arguments.chj_zip, "F2333C1042_", "L06"), territory)
    features = [
        feature("antiguo", ancient, "Ajuntament de València · Espacios Verdes"),
        feature("nuevo", modern, "Confederación Hidrográfica del Júcar · PHJ 2022–2027 · 15-19"),
        feature("albufera", lagoon, "Confederación Hidrográfica del Júcar · PHJ 2022–2027 · L06"),
    ]
    write_overlay(root / "public/data/valencia/agua.geojson", features)


if __name__ == "__main__":
    main()
