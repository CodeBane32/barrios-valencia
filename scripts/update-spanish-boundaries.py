"""Refresh Spain's provinces and autonomous communities from the IGN and INE."""

import argparse
import json
import re
from collections import defaultdict
from html import unescape
from pathlib import Path
from subprocess import check_output

from pyproj import Transformer
from shapely import coverage_is_valid, coverage_simplify, force_2d, make_valid, set_precision, transform, union_all
from shapely.geometry import mapping, shape


ROOT = Path(__file__).resolve().parents[1]
IGN = "https://api-features.ign.es/collections/administrativeunit/items?nationallevelname=Provincia&limit=1000&f=json"
INE = "https://www.ine.es/daco/daco42/codmun/cod_ccaa_provincia.htm"
ATTRIBUTION = "Obra derivada de Unidades Administrativas del IGN, CC BY 4.0, ign.es. Códigos y relación territorial del INE."
CITY_CODES = {"51", "52"}


def read_source(path, url):
    return path.read_bytes() if path else check_output([
        "curl", "--fail", "--silent", "--show-error", "--location", "--compressed", "--max-time", "180", url,
    ])


def region_name(name):
    base, separator, prefix = name.rpartition(", ")
    return f"{prefix} {base}" if separator else name


def read_crosswalk(page):
    rows = re.findall(r"<td\b[^>]*>(\d{2})</td>\s*<td\b[^>]*>([^<]+)</td>\s*"
                      r"<td\b[^>]*>(\d{2})</td>\s*<td\b[^>]*>[^<]+</td>", page)
    names = {code: region_name(unescape(name).strip()) for code, name, _ in rows}
    province_to_region = {province: code for code, _, province in rows}
    if set(names) != {f"{code:02d}" for code in range(1, 20)} or len(rows) != 52 or len(province_to_region) != 52:
        raise ValueError("Comprueba la relación de provincias y comunidades del INE.")
    return names, province_to_region


def polygon_parts(geometry):
    if geometry.geom_type == "Polygon" and not geometry.is_empty:
        yield geometry
    elif geometry.geom_type in {"MultiPolygon", "GeometryCollection"}:
        for part in geometry.geoms:
            yield from polygon_parts(part)


def prepare_geometries(collection, province_to_region):
    rows = collection["features"]
    if len(rows) != collection.get("numberMatched"):
        raise ValueError("La descarga de recintos del IGN está incompleta.")
    to_meters = Transformer.from_crs(4326, 3035, always_xy=True).transform
    units = {}
    for row in rows:
        properties = row["properties"]
        national_code = properties["nationalcode"]
        region, province = national_code[2:4], national_code[4:6]
        if province not in province_to_region:
            continue
        if province in units or province_to_region[province] != region:
            raise ValueError(f"El código provincial {province} no coincide con la relación del INE.")
        raw = transform(force_2d(shape(row["geometry"])), to_meters, interleaved=False)
        geometry = set_precision(union_all(list(polygon_parts(make_valid(raw)))), 0.01)
        name = properties["nameunit"].strip().replace("/", " / ")
        units[province] = (name, region, geometry)
    if units.keys() != province_to_region.keys():
        raise ValueError("Faltan recintos de provincias o ciudades autónomas del IGN.")
    return units


def write_collection(path, features):
    header = json.dumps({"type": "FeatureCollection", "attribution": ATTRIBUTION}, ensure_ascii=False, separators=(",", ":"))
    path.write_text(header[:-1] + ',"features":[\n'
                    + ",\n".join(json.dumps(feature, ensure_ascii=False, separators=(",", ":")) for feature in features)
                    + "\n]}\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ign", type=Path, help="Usar una descarga previa del GeoJSON del IGN.")
    parser.add_argument("--ine", type=Path, help="Usar una descarga previa de la tabla del INE.")
    args = parser.parse_args()
    names, province_to_region = read_crosswalk(read_source(args.ine, INE).decode("utf-8"))
    units = prepare_geometries(json.loads(read_source(args.ign, IGN)), province_to_region)
    codes = sorted(units)
    geometries = [units[code][2] for code in codes]
    if not coverage_is_valid(geometries):
        raise ValueError("Comprueba la topología de los recintos provinciales del IGN.")
    geometries = coverage_simplify(geometries, 65)
    group = defaultdict(list)
    provinces = []
    to_wgs84 = Transformer.from_crs(3035, 4326, always_xy=True).transform

    def feature(code, name, region, projected):
        geometry = set_precision(transform(projected, to_wgs84, interleaved=False), 1e-6)
        if not name or geometry.is_empty or not geometry.is_valid or geometry.geom_type not in {"Polygon", "MultiPolygon"}:
            raise ValueError(f"Recinto español inválido: {code} {name}.")
        return {"type": "Feature", "geometry": mapping(geometry),
                "properties": {"id": code, "nombre": name, "regionCode": region}}

    for code, geometry in zip(codes, geometries):
        name, region, _ = units[code]
        group[region].append(geometry)
        if code not in CITY_CODES:
            provinces.append(feature(code.zfill(3), name, region, geometry))
    regions = [feature(code, names[code], code, union_all(group[code])) for code in sorted(names)]

    folder = ROOT / "public" / "data" / "espana"
    folder.mkdir(parents=True, exist_ok=True)
    write_collection(folder / "barrios.geojson", regions)
    write_collection(folder / "provincias.geojson", provinces)
    regional_choices = [{"code": code, "name": name} for code, name in sorted(names.items()) if int(code) <= 17]
    (ROOT / "src" / "spanish-regions.ts").write_text(
        "// Generado por scripts/update-spanish-boundaries.py.\nexport const spanishRegions = [\n"
        + "".join(f"  {json.dumps(item, ensure_ascii=False)},\n" for item in regional_choices)
        + "] as const;\n", encoding="utf-8",
    )
    print(f"España: {len(regions)} comunidades y ciudades autónomas, {len(provinces)} provincias.")


if __name__ == "__main__":
    main()
