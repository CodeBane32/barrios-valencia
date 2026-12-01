"""Refresh the 88 Canary Island municipalities from the IGN administrative units."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from subprocess import check_output
from urllib.parse import urlencode

from pyproj import Transformer
from shapely import coverage_is_valid, coverage_simplify, force_2d, make_valid, set_precision, transform, union_all
from shapely.geometry import mapping, shape


ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://api-features.ign.es/collections/administrativeunit/items"
ATTRIBUTION = "Obra derivada de Unidades Administrativas del IGN, CC BY 4.0, ign.es"
ISLANDS = {
    "ES703": ("el-hierro", 3),
    "ES704": ("fuerteventura", 6),
    "ES705": ("gran-canaria", 21),
    "ES706": ("la-gomera", 6),
    "ES707": ("la-palma", 14),
    "ES708": ("lanzarote", 7),
    "ES709": ("tenerife", 31),
}


def load_source(path):
    if path:
        return json.loads(path.read_bytes())

    def download(island):
        query = urlencode({"codnut3": island, "nationallevelname": "Municipio", "limit": 40, "f": "json"})
        return json.loads(check_output([
            "curl", "--fail", "--silent", "--show-error", "--location", "--compressed", "--max-time", "180", f"{SOURCE}?{query}",
        ]))["features"]

    with ThreadPoolExecutor(max_workers=len(ISLANDS)) as workers:
        return {"features": [feature for island in workers.map(download, ISLANDS) for feature in island]}


def municipality_name(name):
    base, _, suffix = name.strip().rpartition(", ")
    return f"{suffix} {base}" if suffix in {"El", "La", "Las", "Los"} else name.strip()


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif geometry.geom_type in {"GeometryCollection", "MultiPolygon"}:
        for part in geometry.geoms:
            yield from polygons(part)


def build(collection):
    features = collection["features"]
    expected = sum(count for _, count in ISLANDS.values())
    if collection.get("numberMatched", expected) != expected or len(features) != expected:
        raise ValueError(f"Se esperaban los {expected} municipios de Canarias.")
    to_meters = Transformer.from_crs(4326, 4083, always_xy=True).transform
    to_wgs84 = Transformer.from_crs(4083, 4326, always_xy=True).transform
    catalog = []
    geometries = []
    for feature in sorted(features, key=lambda item: item["properties"]["nationalcode"]):
        source = feature["properties"]
        if source["codnut2"] != "ES70" or source["nationallevelname"] != "Municipio":
            raise ValueError("La descarga contiene una entidad fuera del ámbito municipal de Canarias.")
        code = source["nationalcode"][-5:]
        name = municipality_name(source["nameunit"])
        island, _ = ISLANDS[source["codnut3"]]
        geometry = transform(force_2d(shape(feature["geometry"])), to_meters, interleaved=False)
        geometry = set_precision(union_all(list(polygons(make_valid(geometry)))), 0.01)
        if geometry.is_empty or not name or not code.startswith(("35", "38")):
            raise ValueError(f"Registro municipal inválido: {code} {name}.")
        catalog.append({"id": code, "nombre": name, "island": island})
        geometries.append(geometry)

    ids = {item["id"] for item in catalog}
    names = {item["nombre"] for item in catalog}
    if len(ids) != expected or len(names) != expected:
        raise ValueError("Hay códigos o nombres municipales repetidos.")
    for island, count in ISLANDS.values():
        if sum(item["island"] == island for item in catalog) != count:
            raise ValueError(f"Comprueba el recuento de municipios de {island}.")
    if coverage_is_valid(geometries):
        geometries = coverage_simplify(geometries, 8)

    output = []
    for properties, geometry in zip(catalog, geometries):
        geographic = set_precision(transform(geometry, to_wgs84, interleaved=False), 1e-7)
        if geographic.is_empty or not geographic.is_valid or geographic.geom_type not in {"Polygon", "MultiPolygon"}:
            raise ValueError(f"Geometría municipal inválida: {properties['id']}.")
        output.append({"type": "Feature", "properties": properties, "geometry": mapping(geographic)})
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Usar una descarga previa de la consulta del IGN.")
    args = parser.parse_args()
    features = build(load_source(args.source))
    folder = ROOT / "public" / "data" / "canarias"
    folder.mkdir(parents=True, exist_ok=True)
    header = json.dumps({"type": "FeatureCollection", "attribution": ATTRIBUTION}, ensure_ascii=False, separators=(",", ":"))
    (folder / "barrios.geojson").write_text(
        header[:-1] + ',"features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )
    print(f"Canarias: {len(features)} municipios con códigos únicos.")


if __name__ == "__main__":
    main()
