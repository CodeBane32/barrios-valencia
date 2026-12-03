"""Refresh the municipalities of the Comunitat Valenciana from the ICV."""

import argparse
import io
import json
from collections import Counter
from pathlib import Path
from subprocess import check_output
from urllib.parse import urlencode
from zipfile import ZipFile

import shapefile
from pyproj import CRS, Transformer
from shapely import coverage_is_valid, coverage_simplify, make_valid, set_precision, transform, union_all
from shapely.geometry import mapping, shape


ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://terramapas.icv.gva.es/0105_Delimitaciones"
ATTRIBUTION = "Institut Cartogràfic Valencià, Delimitación territorial de los municipios de la Comunitat Valenciana"
PROVINCES = {"03": 141, "12": 135, "46": 266}


def load_source(path):
    if path:
        return path.read_bytes()
    query = urlencode({
        "request": "GetFeature", "service": "WFS", "version": "2.0.0",
        "typename": "ICV.Municipios", "outputformat": "shp",
    })
    return check_output(["curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "180", f"{SOURCE}?{query}"])


def polygon_parts(geometry):
    if not geometry.is_empty:
        if geometry.geom_type == "Polygon":
            yield geometry
        elif geometry.geom_type in {"GeometryCollection", "MultiPolygon"}:
            for part in geometry.geoms:
                yield from polygon_parts(part)


def build(data):
    with ZipFile(io.BytesIO(data)) as archive:
        stem = "ICV.Municipios"
        crs = CRS.from_wkt(archive.read(stem + ".prj").decode())
        with shapefile.Reader(shp=archive.open(stem + ".shp"), dbf=archive.open(stem + ".dbf"), encoding="cp1252") as reader:
            records = sorted(reader.iterShapeRecords(), key=lambda item: item.record["cod_ine_mu"])
    ids = [row.record["cod_ine_mu"] for row in records]
    names = [row.record["noms_mun"].strip().replace("/", " / ") for row in records]
    if (Counter(code[:2] for code in ids) != PROVINCES or len(ids) != len(set(ids))
            or any(len(code) != 5 or not code.isdigit() for code in ids)
            or not all(names) or len(names) != len(set(names))):
        raise ValueError("Revisa los nombres, los códigos del INE y los recuentos provinciales del ICV.")

    projected = [
        set_precision(union_all(list(polygon_parts(make_valid(shape(row.shape.__geo_interface__))))), 0.01)
        for row in records
    ]
    if coverage_is_valid(projected):
        projected = coverage_simplify(projected, 12)

    to_wgs84 = Transformer.from_crs(crs, 4326, always_xy=True).transform
    geographic = set_precision(transform(projected, to_wgs84, interleaved=False), 1e-7)
    features = []
    for code, name, geometry in zip(ids, names, geographic):
        if geometry.is_empty or not geometry.is_valid or geometry.geom_type not in {"Polygon", "MultiPolygon"}:
            raise ValueError(f"Recinto inválido para {name} ({code}).")
        features.append({
            "type": "Feature", "properties": {"id": code, "nombre": name}, "geometry": mapping(geometry),
        })
    return features


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Usar el archivo SHP ZIP descargado del ICV.")
    args = parser.parse_args()
    features = build(load_source(args.source))
    folder = ROOT / "public" / "data" / "comunitat-valenciana"
    folder.mkdir(parents=True, exist_ok=True)
    header = json.dumps({"type": "FeatureCollection", "attribution": ATTRIBUTION}, ensure_ascii=False, separators=(",", ":"))
    (folder / "barrios.geojson").write_text(
        header[:-1] + ',"features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )
    print(f"Comunitat Valenciana: {len(features)} municipios con códigos únicos.")


if __name__ == "__main__":
    main()
