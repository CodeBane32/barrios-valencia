"""Refresh the ten additional cities from the sources described in DATA.md."""

import argparse
import io
import json
import re
import sys
from collections import defaultdict
from contextlib import contextmanager
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory
from urllib.parse import urlencode
from zipfile import ZipFile

import duckdb
import shapefile
from pyproj import CRS, Transformer
from shapely import coverage_is_valid, coverage_simplify, force_2d, from_wkb, get_parts, make_valid, set_precision, transform, union_all
from shapely.geometry import box, mapping, shape


ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    "malaga.json": "https://datosabiertos.malaga.eu/recursos/urbanismoEInfraestructura/planimetria/callejero/da_cartografiaBarrio-4326.geojson",
    "murcia.json": "https://sitam.murcia.es/server/rest/services/pedanias_barrios_WFS_V2/MapServer/10",
    "las-palmas.json": "https://sit.laspalmasgc.es/server/rest/services/opendata/barrios/MapServer/0",
    "coruna.json": "https://ide.coruna.gal/server/rest/services/Publica/CB_DIVISIONES_ADMINISTRATIVAS/MapServer/3",
    "valladolid.json": "https://gisava.valladolid.es/server/rest/services/Barrios_y_Subzonas_de_Valladolid/MapServer/0",
    "donostia.zip": "https://www.donostia.eus/datosabiertos/recursos/mapa_auzoak/Auzoak.zip",
    "pamplona.zip": "https://sig.pamplona.es/descargas/URBA_Pol_Barrios.zip",
    "eustat.zip": "https://www.geo.euskadi.eus/cartografia/DatosDescarga/Limites/Unidades_estadisticas/BARRIOS_EUSTAT_5000_ETRS89.zip",
    "sadei.rar": "https://sadei.es/tematico/aplicaciones/Mapas/Barrios/Barrios_shp.rar",
}
COUNTS = {
    "malaga": 419, "murcia": 83, "las-palmas": 112, "bilbao": 40, "valladolid": 41,
    "gijon": 27, "oviedo": 29, "coruna": 109, "pamplona": 14, "donostia": 19,
}
COLLECTIONS = {
    "malaga": ("malaga.json", "NUMBARRIO", "NOMBARRIO"),
    "murcia": ("murcia.json", "id", "nombre"),
    "las-palmas": ("las-palmas.json", "OBJECTID", "NUCL_DS_NOMBRE"),
    "coruna": ("coruna.json", "objectid", "nom_barrio"),
    "valladolid": ("valladolid.json", "CODIGO_BAR", "NOMBRE_BAR"),
}
SHAPEFILES = {
    "bilbao": ("eustat.zip", "BAR_BARR", "BAR_DS_O", "latin-1"),
    "donostia": ("donostia.zip", "KodAuzo", "IzenAuzo", "utf-8"),
    "pamplona": ("pamplona.zip", "ID_N", "BARRIO", "latin-1"),
    "gijon": ("sadei.rar", "CodeB", "Barrio", "latin-1"),
    "oviedo": ("sadei.rar", "CodeB", "Barrio", "latin-1"),
}
OVERTURE = "2026-11-18.0"
COASTAL = {"malaga", "las-palmas", "bilbao", "gijon", "coruna", "donostia"}
NAME_CORRECTIONS = {
    "coruna": {
        "Darsena de Oza": "Dársena de Oza", "Castrillon": "Castrillón",
        "Orzan": "Orzán", "Agra do Orzan": "Agra do Orzán",
        "Darsena da Mariña": "Dársena da Mariña", "San Xose": "San Xosé",
    },
    "las-palmas": {
        "Cuesta Ramon": "Cuesta Ramón", "Jinamar": "Jinámar", "Marzagan": "Marzagán",
        "Zurbaran": "Zurbarán", "Zarate": "Zárate", "El Batan": "El Batán",
        "San Cristobal": "San Cristóbal", "Vega de San Jose": "Vega de San José", "Ciudad Jardin": "Ciudad Jardín",
        "San Juan - San Jose": "San Juan - San José", "San Francisco - San Nicolas": "San Francisco - San Nicolás",
        "El Toscon": "El Toscón", "El Cardon": "El Cardón", "Diaz Casanova": "Díaz Casanova",
        "San Lazaro": "San Lázaro", "El Roman": "El Román", "San Jose del Alamo": "San José del Álamo",
    },
    "murcia": {
        "La Purisima-Barriomar": "La Purísima-Barriomar", "Sta. Maria de Gracia": "Santa María de Gracia",
        "Ntra. Sra. Fuensanta": "Nuestra Señora de la Fuensanta", "San Andres": "San Andrés",
        "San Bartolome": "San Bartolomé", "San Nicolas": "San Nicolás", "Sta. Eulalia": "Santa Eulalia",
        "San Antolin": "San Antolín", "San Anton": "San Antón", "San Pio X": "San Pío X",
        "Beniajan": "Beniaján", "Jeronimo y Avileses": "Jerónimo y Avileses", "Santo Angel": "Santo Ángel",
        "Javali Nuevo": "Javalí Nuevo", "Javali Viejo": "Javalí Viejo", "San Jose de la Vega": "San José de la Vega",
        "Rincon de Seca": "Rincón de Seca", "San Gines": "San Ginés", "Rincon de Beniscornia": "Rincón de Beniscornia",
        "Alquerias": "Alquerías", "Los Martinez del Puerto": "Los Martínez del Puerto",
    },
}


def title_name(name, city):
    name = " ".join(name.split())
    if name.isupper():
        lowercase = {"a", "al", "da", "das", "de", "del", "do", "dos", "el", "la", "las", "lo", "los", "o", "os", "y"}

        def title_word(match):
            word = match[0]
            if word in {"I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"}:
                return word
            return word.lower() if match.start() and word.lower() in lowercase else word.capitalize()

        name = re.sub(r"[^\W\d_]+", title_word, name)
    return NAME_CORRECTIONS.get(city, {}).get(name, name)


def polygon_parts(geometry):
    if not geometry.is_empty:
        if geometry.geom_type == "Polygon":
            yield geometry
        elif geometry.geom_type in {"GeometryCollection", "MultiPolygon"}:
            for item in get_parts(geometry):
                yield from polygon_parts(item)


def polygonal(geometry):
    return union_all(list(polygon_parts(make_valid(force_2d(geometry)))))


def feature(geometry, **properties):
    return {"type": "Feature", "properties": properties, "geometry": mapping(geometry)}


def write_collection(destination, features):
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        '{"type":"FeatureCollection","features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )


def source_file(name, folder, offline):
    path = folder / name
    if not offline and not path.exists():
        url = SOURCES[name]
        if "/MapServer/" in url:
            query = urlencode({"f": "geojson", "where": "1=1", "outFields": "*", "outSR": 4326})
            url = f"{url}/query?{query}"
        path.write_bytes(check_output(["curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "60", url]))
    return path


@contextmanager
def shapefile_source(path, encoding):
    if path.suffix == ".rar":
        tar = "tar" if sys.platform == "win32" else "bsdtar"

        def data(suffix):
            return check_output([tar, "-xOf", str(path), "Barrios." + suffix])

        with shapefile.Reader(shp=io.BytesIO(data("shp")), dbf=io.BytesIO(data("dbf")), encoding=encoding) as reader:
            yield reader, CRS.from_wkt(data("prj").decode())
    else:
        with ZipFile(path) as archive:
            stem = next(name[:-3] for name in archive.namelist() if name.endswith(".shp"))
            with shapefile.Reader(shp=archive.open(stem + "shp"), dbf=archive.open(stem + "dbf"), encoding=encoding) as reader:
                yield reader, CRS.from_wkt(archive.read(stem + "prj").decode())


def include(city, props):
    if city == "bilbao":
        return props["BAR_PROV"] == "48" and props["BAR_MUNI"] == "020" and not props["BAR_DS_O"].startswith("Diseminado")
    if city == "las-palmas":
        return props["NUCL_DS_NOMBRE"].strip() != "DISEMINADO"
    if city == "valladolid":
        return props["CODIGO_BAR"] != "00"
    if city in {"gijon", "oviedo"}:
        return props["CodeB"].startswith("24" if city == "gijon" else "44")
    return True


def neighborhood_rows(city, read):
    if city in COLLECTIONS:
        path, id_field, name_field = COLLECTIONS[city]
        data = json.loads(read(path).read_text(encoding="utf-8-sig"))
        features = data.get("features")
        if data.get("exceededTransferLimit") or not features or data.get("numberMatched", len(features)) != len(features):
            raise ValueError(f"No se recibió una colección completa de {city}.")
        for item in features:
            props = item["properties"]
            if include(city, props):
                yield props[id_field], props[name_field], shape(item["geometry"])
        return

    path, id_field, name_field, encoding = SHAPEFILES[city]
    with shapefile_source(read(path), encoding) as (source, crs):
        project = Transformer.from_crs(crs, 4326, always_xy=True).transform
        for record in source.iterShapeRecords():
            props = record.record.as_dict()
            if include(city, props):
                yield props[id_field], props[name_field], transform(shape(record.shape.__geo_interface__), project, interleaved=False)


def prepare_neighborhoods(city, read):
    parts = defaultdict(list)
    names = {}
    for code, name, geometry in neighborhood_rows(city, read):
        ident = str(code).strip()
        name = title_name(name, city)
        if code is None or not ident or not name or names.setdefault(ident, name) != name:
            raise ValueError(f"Hay un código sin nombre único en {city}: {code}.")
        parts[ident].append(polygonal(geometry))
    expected = COUNTS[city]
    if len(parts) != expected or len(set(names.values())) != expected:
        raise ValueError(f"Se esperaban {expected} nombres y códigos distintos en {city}.")
    identifiers = sorted(parts)
    geometries = [set_precision(union_all(parts[ident]), 1e-7) for ident in identifiers]
    if city == "donostia":
        to_meters = Transformer.from_crs(4326, 25830, always_xy=True).transform
        to_wgs84 = Transformer.from_crs(25830, 4326, always_xy=True).transform
        projected = transform(geometries, to_meters, interleaved=False)
        if not coverage_is_valid(projected):
            raise ValueError("Revisa los límites compartidos de Donostia antes de simplificarlos.")
        geometries = set_precision(transform(coverage_simplify(projected, 2), to_wgs84, interleaved=False), 1e-7)

    neighborhoods = []
    for ident, geometry in zip(identifiers, geometries):
        if geometry.geom_type not in {"Polygon", "MultiPolygon"} or geometry.is_empty or not geometry.is_valid:
            raise ValueError(f"Geometría inválida en {city}: {ident}.")
        neighborhoods.append(feature(geometry, id=ident, nombre=names[ident]))
    return neighborhoods


def prepare_water(db, city, neighborhoods):
    territory = union_all([shape(item["geometry"]) for item in neighborhoods])
    west, south, east, north = territory.bounds
    # Keep the ocean visible beyond the furthest game frame.
    coastal = city in COASTAL
    padding = max(east - west, north - south) if coastal else 0
    extent = box(west - padding, south - padding, east + padding, north + padding)
    x0, y0, x1, y1 = extent.bounds
    rows = db.execute("""
        SELECT subtype, ST_AsWKB(geometry)
        FROM read_parquet(?)
        WHERE bbox.xmax >= ? AND bbox.xmin <= ? AND bbox.ymax >= ? AND bbox.ymin <= ?
          AND subtype IN ('ocean', 'river', 'stream', 'lake', 'pond', 'reservoir', 'canal', 'water')
          AND (subtype <> 'ocean' OR ?)
          AND ST_GeometryType(geometry) IN ('POLYGON', 'MULTIPOLYGON')
        ORDER BY id
    """, [f"s3://overturemaps-us-west-2/release/{OVERTURE}/theme=base/type=water/*", x0, x1, y0, y1, coastal]).fetchall()

    # The smaller mask limits rivers and ponds to the playable area.
    surfaces = []
    for subtype, wkb in rows:
        geometry = polygonal(from_wkb(wkb))
        mask = extent if subtype == "ocean" else territory
        if geometry.intersects(mask):
            pieces = polygon_parts(geometry.intersection(mask))
            surfaces.extend(part.simplify(0.000018, preserve_topology=True) for part in pieces if part.area >= 2e-9)
    water = set_precision(polygonal(union_all(surfaces)), 1e-7)
    if water.is_empty or not water.is_valid:
        raise ValueError("No se pudo preparar una capa de agua válida.")
    return [feature(water, stroke=False)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cities", nargs="+", choices=COUNTS)
    parser.add_argument("--source-dir", type=Path, help="Usar archivos originales de límites descargados previamente.")
    parser.add_argument("--duckdb-extensions", type=Path)
    args = parser.parse_args()
    options = {"extension_directory": args.duckdb_extensions.resolve().as_posix()} if args.duckdb_extensions else {}
    with TemporaryDirectory() as cache, duckdb.connect(config=options) as db:
        db.execute("INSTALL httpfs; INSTALL spatial; LOAD httpfs; LOAD spatial; SET s3_region = 'us-west-2'")
        folder = args.source_dir or Path(cache)

        def read(name):
            return source_file(name, folder, args.source_dir is not None)

        for city in args.cities:
            neighborhoods = prepare_neighborhoods(city, read)
            water = prepare_water(db, city, neighborhoods)
            destination = ROOT / "public" / "data" / city
            write_collection(destination / "barrios.geojson", neighborhoods)
            write_collection(destination / "agua.geojson", water)
            print(f"{city}: {len(neighborhoods)} divisiones y capa de agua", flush=True)


if __name__ == "__main__":
    main()
