"""Refresh the Madrid neighborhood and water files from the municipal Geoportal."""

import argparse
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from pyproj import Transformer
from shapely import get_parts, make_valid, transform, union_all
from shapely.geometry import MultiPolygon, mapping, shape


BASE = "https://sigma.madrid.es/hosted/rest/services/CARTOGRAFIA/"
NEIGHBORHOOD_LAYER = "LIMITES_ADMINISTRATIVOS/MapServer/25"
WATER_LAYER = "GRANDES_AREAS_INFRAESTRUCTURAS/MapServer/1"


def load_layer(layer, fields, local_file):
    if local_file:
        collection = json.loads(local_file.read_text(encoding="utf-8"))
    else:
        query = urlencode({
            "where": "1=1", "outFields": fields, "outSR": "4326",
            "returnZ": "false", "returnM": "false", "f": "geojson",
        })
        with urlopen(f"{BASE}{layer}/query?{query}", timeout=60) as response:
            collection = json.load(response)
    if collection.get("type") != "FeatureCollection" or collection.get("exceededTransferLimit"):
        raise ValueError(f"No se recibió una colección completa de {layer}.")
    return collection["features"]


def polygon_parts(geometry):
    if geometry.geom_type == "Polygon":
        if not geometry.is_empty:
            yield geometry
        return
    for part in get_parts(geometry):
        if part.geom_type in {"Polygon", "MultiPolygon", "GeometryCollection"}:
            yield from polygon_parts(part)


def prepare_neighborhoods(source):
    neighborhoods = [{
        "type": "Feature",
        "properties": {"id": item["properties"]["COD_BAR"], "nombre": item["properties"]["NOMBRE"].strip()},
        "geometry": item["geometry"],
    } for item in source]
    ids = {item["properties"]["id"] for item in neighborhoods}
    if len(neighborhoods) != 131 or len(ids) != 131:
        raise ValueError("Se esperaban 131 barrios con códigos únicos. Revisa el inventario municipal.")
    if any(not item["properties"]["nombre"] or item["geometry"]["type"] not in {"Polygon", "MultiPolygon"}
           for item in neighborhoods):
        raise ValueError("Hay barrios sin nombre o con una geometría no poligonal.")
    return sorted(neighborhoods, key=lambda item: int(item["properties"]["id"]))


def prepare_water(source, neighborhoods):
    to_meters = Transformer.from_crs(4326, 25830, always_xy=True).transform
    to_wgs84 = Transformer.from_crs(25830, 4326, always_xy=True).transform

    def projected_polygons(features):
        for item in features:
            geometry = transform(shape(item["geometry"]), to_meters, interleaved=False)
            yield from polygon_parts(make_valid(geometry))

    territory = union_all(list(projected_polygons(neighborhoods)))
    water = union_all([polygon.simplify(2, preserve_topology=True) for polygon in projected_polygons(source)])
    parts = list(polygon_parts(water.intersection(territory)))
    if not parts:
        raise ValueError("No hay masas de agua dentro del municipio de Madrid.")
    geometry = parts[0] if len(parts) == 1 else MultiPolygon(parts)
    if not geometry.is_valid:
        raise ValueError("La capa de agua preparada contiene una geometría inválida.")
    return {
        "type": "Feature",
        "properties": {"stroke": False},
        "geometry": mapping(transform(geometry, to_wgs84, interleaved=False)),
    }


def write_collection(destination, features):
    destination.write_text(
        '{"type":"FeatureCollection","features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--barrios", type=Path)
    parser.add_argument("--agua", type=Path)
    args = parser.parse_args()
    neighborhoods = prepare_neighborhoods(load_layer(NEIGHBORHOOD_LAYER, "COD_BAR,NOMBRE", args.barrios))
    water = prepare_water(load_layer(WATER_LAYER, "OBJECTID", args.agua), neighborhoods)
    destination = Path(__file__).resolve().parents[1] / "public/data/madrid"
    destination.mkdir(parents=True, exist_ok=True)
    write_collection(destination / "barrios.geojson", neighborhoods)
    write_collection(destination / "agua.geojson", [water])
    print(f"Madrid: {len(neighborhoods)} barrios y capa de agua guardados.")


if __name__ == "__main__":
    main()
