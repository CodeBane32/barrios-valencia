"""Generate the game's Túria overlay from the municipal garden and CHJ downloads."""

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


def new_channel(archive_file):
    with ZipFile(archive_file) as archive:
        river_path = next(name[:-4] for name in archive.namelist()
                          if name.startswith("F2333C1045_") and name.endswith(".shp"))
        source_crs = CRS.from_wkt(archive.read(river_path + ".prj").decode())
        with shapefile.Reader(shp=archive.open(river_path + ".shp"),
                              shx=archive.open(river_path + ".shx"),
                              dbf=archive.open(river_path + ".dbf"),
                              encoding="utf-8") as reader:
            parts = [
                shape(item.shape.__geo_interface__)
                for item in reader.iterShapeRecords(fields=["CodMasaAgu"])
                if item.record["CodMasaAgu"] == "15-19"
            ]
    if not parts:
        raise ValueError("No se encontró la masa 15-19 del nuevo cauce del Túria.")

    axis = reproject(union_all(parts), source_crs, 25830)
    # The municipal plan describes a nominal channel width of 200 m.
    return axis.buffer(100, cap_style="flat").simplify(2, preserve_topology=True)


def clip_to_neighborhoods(channel, neighborhoods_file):
    features = json.loads(neighborhoods_file.read_text(encoding="utf-8"))["features"]
    # Clip in the same projection Leaflet uses to draw the neighborhood edges.
    territory = union_all([
        make_valid(reproject(shape(item["geometry"]), 4326, 3857))
        for item in features
    ])
    clipped = reproject(channel, 4326, 3857).intersection(territory)
    if clipped.geom_type == "GeometryCollection":
        clipped = union_all([
            part for part in get_parts(clipped)
            if part.geom_type in {"Polygon", "MultiPolygon"}
        ])
    return reproject(clipped, 3857, 4326)


def feature(channel, geometry, source):
    if geometry.is_empty or not geometry.is_valid or geometry.geom_type not in {"Polygon", "MultiPolygon"}:
        raise ValueError(f"El cauce {channel} debe tener una geometría poligonal válida.")
    return {
        "type": "Feature",
        "properties": {"cauce": channel, "origen": source},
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
    ancient = reproject(old_channel(arguments.garden), 25830, 4326)
    modern = reproject(new_channel(arguments.chj_zip), 25830, 4326)
    modern = clip_to_neighborhoods(modern, root / "public/data/barrios.geojson")
    features = [
        feature("antiguo", ancient, "Ajuntament de València · Espacios Verdes"),
        feature("nuevo", modern, "Confederación Hidrográfica del Júcar · PHJ 2022–2027 · 15-19"),
    ]
    write_overlay(root / "src/data/turia.geojson", features)


if __name__ == "__main__":
    main()
