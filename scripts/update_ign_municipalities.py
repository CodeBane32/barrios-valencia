"""Refresh municipality maps from the IGN administrative units."""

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
MAPS = {
    "canarias": (4083, ("35", "38"), ISLANDS),
    "ciudad-real-provincia": (25830, ("13",), {"ES422": (None, 102)}),
    "cuenca-provincia": (25830, ("16",), {"ES423": (None, 238)}),
    "guadalajara-provincia": (25830, ("19",), {"ES424": (None, 288)}),
}


def load_source(path, regions):
    if path:
        return json.loads(path.read_bytes())

    def download(region):
        _, count = regions[region]
        query = urlencode({"codnut3": region, "nationallevelname": "Municipio", "limit": max(count, 1000), "f": "json"})
        result = json.loads(check_output([
            "curl", "--fail", "--silent", "--show-error", "--location", "--compressed", "--max-time", "180", f"{SOURCE}?{query}",
        ]))
        if result.get("numberMatched") != len(result["features"]):
            raise ValueError(f"La descarga de recintos de {region} está incompleta.")
        return result["features"]

    with ThreadPoolExecutor(max_workers=len(regions)) as workers:
        return {"features": [feature for region in workers.map(download, regions) for feature in region]}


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


def build(collection, crs, province_codes, regions):
    raw_features = collection["features"]
    if collection.get("numberMatched", len(raw_features)) != len(raw_features):
        raise ValueError("La descarga de recintos del IGN está incompleta.")
    # El IGN también devuelve territorios de jurisdicción compartida con códigos distintos de la provincia.
    features = [
        feature for feature in raw_features
        if feature["properties"]["nationalcode"][-5:].startswith(province_codes)
    ]
    expected = sum(count for _, count in regions.values())
    if len(features) != expected:
        raise ValueError(f"Se esperaban {expected} municipios en la descarga.")
    to_meters = Transformer.from_crs(4326, crs, always_xy=True).transform
    to_wgs84 = Transformer.from_crs(crs, 4326, always_xy=True).transform
    catalog = []
    geometries = []
    for feature in sorted(features, key=lambda item: item["properties"]["nationalcode"]):
        source = feature["properties"]
        if source["codnut3"] not in regions or source["nationallevelname"] != "Municipio":
            raise ValueError("La descarga contiene una entidad fuera del ámbito municipal solicitado.")
        code = source["nationalcode"][-5:]
        name = municipality_name(source["nameunit"])
        island, _ = regions[source["codnut3"]]
        geometry = transform(force_2d(shape(feature["geometry"])), to_meters, interleaved=False)
        geometry = set_precision(union_all(list(polygons(make_valid(geometry)))), 0.01)
        if geometry.is_empty or not name or not code.isdigit() or len(code) != 5:
            raise ValueError(f"Registro municipal inválido: {code} {name}.")
        properties = {"id": code, "nombre": name}
        if island:
            properties["island"] = island
        catalog.append(properties)
        geometries.append(geometry)

    ids = {item["id"] for item in catalog}
    names = {item["nombre"] for item in catalog}
    if len(ids) != expected or len(names) != expected:
        raise ValueError("Hay códigos o nombres municipales repetidos.")
    for region, (_, count) in regions.items():
        if sum(feature["properties"]["codnut3"] == region for feature in features) != count:
            raise ValueError(f"Comprueba el recuento de municipios de {region}.")
    if coverage_is_valid(geometries):
        geometries = coverage_simplify(geometries, 8)

    output = []
    for properties, geometry in zip(catalog, geometries):
        geographic = set_precision(transform(geometry, to_wgs84, interleaved=False), 1e-7)
        if geographic.is_empty or not geographic.is_valid or geographic.geom_type not in {"Polygon", "MultiPolygon"}:
            raise ValueError(f"Geometría municipal inválida: {properties['id']}.")
        output.append({"type": "Feature", "properties": properties, "geometry": mapping(geographic)})
    return output


def main(default_map=None):
    parser = argparse.ArgumentParser(description=__doc__)
    if default_map is None:
        parser.add_argument("map_id", choices=MAPS)
    parser.add_argument("--source", type=Path, help="Usar una descarga previa de la consulta del IGN.")
    args = parser.parse_args()
    map_id = default_map or args.map_id
    crs, province_codes, regions = MAPS[map_id]
    features = build(load_source(args.source, regions), crs, province_codes, regions)
    folder = ROOT / "public" / "data" / map_id
    folder.mkdir(parents=True, exist_ok=True)
    header = json.dumps({"type": "FeatureCollection", "attribution": ATTRIBUTION}, ensure_ascii=False, separators=(",", ":"))
    (folder / "barrios.geojson").write_text(
        header[:-1] + ',"features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )
    print(f"{map_id}: {len(features)} municipios con códigos únicos.")


if __name__ == "__main__":
    main()
