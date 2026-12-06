"""Refresh the Italian region and province maps from Istat."""

import argparse
import io
import json
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile

import shapefile
from pyproj import CRS, Transformer
from shapely import coverage_is_valid, coverage_simplify, make_valid, set_precision, transform, union_all
from shapely.geometry import mapping, shape


ROOT = Path(__file__).resolve().parents[1]
DATE = "01012026"
SOURCE = f"https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti{DATE}_g.zip"
ATTRIBUTION = "Istat, Confini delle unità amministrative a fini statistici, 1 gennaio 2026 · CC BY 4.0"


def polygon_parts(geometry):
    if geometry.geom_type == "Polygon" and not geometry.is_empty:
        yield geometry
    elif geometry.geom_type in {"MultiPolygon", "GeometryCollection"}:
        for part in geometry.geoms:
            yield from polygon_parts(part)


def build(archive, layer, id_field, name_field, id_width, count):
    layer_name = f"{layer}{DATE}_g"
    stem = f"{layer_name}/{layer_name}_WGS84"
    crs = CRS.from_wkt(archive.read(stem + ".prj").decode())
    with shapefile.Reader(shp=archive.open(stem + ".shp"), dbf=archive.open(stem + ".dbf"), encoding="utf-8") as reader:
        rows = sorted(reader.iterShapeRecords(), key=lambda row: row.record[id_field])
    ids = {row.record[id_field] for row in rows}
    names = {row.record[name_field] for row in rows}
    if len(rows) != count or len(ids) != count or len(names) != count:
        raise ValueError(f"Comprueba los códigos y recuentos del Istat para {layer}.")
    geometries = [set_precision(union_all(list(polygon_parts(make_valid(shape(row.shape.__geo_interface__))))), 0.01)
                  for row in rows]
    if coverage_is_valid(geometries):
        geometries = coverage_simplify(geometries, 40)

    to_wgs84 = Transformer.from_crs(crs, 4326, always_xy=True).transform
    features = []
    for row, geometry in zip(rows, geometries):
        record = row.record
        code = str(record[id_field]).zfill(id_width)
        name = record[name_field].strip().replace("/", " / ")
        geographic = set_precision(transform(geometry, to_wgs84, interleaved=False), 1e-6)
        if not name or geographic.is_empty or not geographic.is_valid or geographic.geom_type not in {"Polygon", "MultiPolygon"}:
            raise ValueError(f"Unidad italiana inválida: {code} {name}.")
        features.append({
            "type": "Feature", "geometry": mapping(geographic),
            "properties": {"id": code, "nombre": name, "regionCode": f"{record['COD_REG']:02d}"},
        })
    return features


def write_collection(path, features):
    header = json.dumps({"type": "FeatureCollection", "attribution": ATTRIBUTION}, ensure_ascii=False, separators=(",", ":"))
    path.write_text(header[:-1] + ',"features":[\n'
                    + ",\n".join(json.dumps(feature, ensure_ascii=False, separators=(",", ":")) for feature in features)
                    + "\n]}\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Usar una descarga previa del ZIP generalizado del Istat.")
    args = parser.parse_args()
    data = args.source.read_bytes() if args.source else check_output([
        "curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "180", SOURCE,
    ])
    with ZipFile(io.BytesIO(data)) as archive:
        regions = build(archive, "Reg", "COD_REG", "DEN_REG", 2, 20)
        provinces = build(archive, "ProvCM", "COD_UTS", "DEN_UTS", 3, 110)
    region_codes = {feature["properties"]["id"] for feature in regions}
    if {feature["properties"]["regionCode"] for feature in provinces} != region_codes:
        raise ValueError("La relación entre regiones y provincias del Istat está incompleta.")

    folder = ROOT / "public" / "data" / "italia"
    folder.mkdir(parents=True, exist_ok=True)
    write_collection(folder / "barrios.geojson", regions)
    write_collection(folder / "provincias.geojson", provinces)
    names = [{"code": f["properties"]["id"], "name": f["properties"]["nombre"]} for f in regions]
    (ROOT / "src" / "italian-regions.ts").write_text(
        "// Generado por scripts/update-italian-boundaries.py.\nexport const italianRegions = [\n"
        + "".join(f"  {json.dumps(item, ensure_ascii=False)},\n" for item in names)
        + "] as const;\n", encoding="utf-8",
    )
    print(f"Italia: {len(regions)} regiones y {len(provinces)} unidades provinciales.")


if __name__ == "__main__":
    main()
