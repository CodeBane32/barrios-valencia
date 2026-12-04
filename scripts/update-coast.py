"""Prepare the regional water layers and coastal overview bounds for the game."""

import argparse
import json
from pathlib import Path

import duckdb
from pyproj import Transformer
from shapely import from_wkb, make_valid, set_precision, transform, union_all
from shapely.geometry import box, mapping, shape


ROOT = Path(__file__).resolve().parents[1] / "public" / "data"
COASTAL_CRS = {
    "barcelona": 25831,
    "canarias": 4083,
    "comunitat-valenciana": 25830,
    "coruna": 25829,
    "donostia": 25830,
    "gijon": 25830,
    "las-palmas": 32628,
    "malaga": 25830,
    "valencia": 25830,
}
MARINE_DISTANCE = 2000
SHORE_TOLERANCE = 120
OVERTURE = "2026-11-18.0"
REGIONAL_PADDING = {"canarias": (5, 9), "comunitat-valenciana": (3, 3)}
INLAND_REGIONS = ("ciudad-real-provincia", "cuenca-provincia", "guadalajara-provincia")


def load_city_features(city, layer):
    return json.loads((ROOT / city / (layer + ".geojson")).read_bytes())["features"]


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif geometry.geom_type in {"MultiPolygon", "GeometryCollection"}:
        for part in geometry.geoms:
            yield from polygons(part)


def fetch_water(db, extent, ocean):
    west, south, east, north = extent.bounds
    rows = db.execute("""
        SELECT ST_AsWKB(geometry)
        FROM read_parquet(?)
        WHERE (subtype = 'ocean') = ?
          AND subtype IN ('ocean', 'river', 'stream', 'lake', 'pond', 'reservoir', 'canal', 'water')
          AND ST_GeometryType(geometry) IN ('POLYGON', 'MULTIPOLYGON')
          AND bbox.xmax >= ? AND bbox.xmin <= ? AND bbox.ymax >= ? AND bbox.ymin <= ?
    """, [f"s3://overturemaps-us-west-2/release/{OVERTURE}/theme=base/type=water/*", ocean, west, east, south, north]).fetchall()
    return union_all([
        part
        for (wkb,) in rows
        for part in polygons(make_valid(from_wkb(wkb)).intersection(extent))
    ]).simplify(0.000018, preserve_topology=True)


def water_collection(geometry):
    return {"type": "FeatureCollection", "features": [] if geometry.is_empty else [
        {"type": "Feature", "properties": {"stroke": False}, "geometry": mapping(geometry)}
    ]}


def compact_regional_water(geometry, ocean):
    if ocean:
        return set_precision(geometry.simplify(0.00016, preserve_topology=True), 1e-7)
    parts = [part.simplify(0.00008, preserve_topology=True) for part in polygons(geometry) if part.area >= 1e-7]
    return set_precision(union_all(parts), 1e-7)


def update_inland_water(city, db, territory):
    water = fetch_water(db, territory.envelope, ocean=False)
    inland = make_valid(water.intersection(territory))
    (ROOT / city / "agua.geojson").write_text(
        json.dumps(water_collection(compact_regional_water(inland, ocean=False)), separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


def update_city(city, db):
    neighborhoods = [(f["properties"]["id"], shape(f["geometry"])) for f in load_city_features(city, "barrios")]
    wgs84_territory = union_all([geometry for _, geometry in neighborhoods])
    if city in INLAND_REGIONS:
        update_inland_water(city, db, wgs84_territory)
        print(f"{city}: capa de agua interior actualizada", flush=True)
        return

    to_meters = Transformer.from_crs(4326, COASTAL_CRS[city], always_xy=True).transform
    to_wgs84 = Transformer.from_crs(COASTAL_CRS[city], 4326, always_xy=True).transform
    projected = [(ident, make_valid(transform(geometry, to_meters, interleaved=False))) for ident, geometry in neighborhoods]
    territory = union_all([geometry for _, geometry in projected])
    window = box(*territory.bounds)
    regional_padding = REGIONAL_PADDING.get(city)
    if regional_padding:
        longitude_padding, latitude_padding = regional_padding
        west, south, east, north = wgs84_territory.bounds
        extent = box(west - longitude_padding, south - latitude_padding, east + longitude_padding, north + latitude_padding)
    else:
        margin = 30_000 if city == "valencia" else MARINE_DISTANCE + SHORE_TOLERANCE
        extent = box(*transform(window.buffer(margin), to_wgs84, interleaved=False).bounds)
    sea = fetch_water(db, extent, ocean=True)
    if sea.is_empty:
        raise ValueError(f"No se encontró mar junto a {city}.")
    result = {"boundsByNeighborhood": {}}
    if city == "valencia" or regional_padding:
        result["sea"] = water_collection(compact_regional_water(sea, ocean=True) if regional_padding else sea)
    else:
        # Use the sea as already drawn, while keeping rivers out of the coastal framing.
        water = union_all([make_valid(shape(f["geometry"])) for f in load_city_features(city, "agua")])
        sea = sea.intersection(water)

    seafront = make_valid(transform(sea, to_meters, interleaved=False))
    for ident, geometry in projected:
        if geometry.distance(seafront) <= SHORE_TOLERANCE:
            margin = geometry.buffer(MARINE_DISTANCE + SHORE_TOLERANCE).intersection(seafront)
            if not margin.is_empty:
                wgs84 = transform(margin, to_wgs84, interleaved=False)
                result["boundsByNeighborhood"][ident] = [round(value, 7) for value in wgs84.bounds]

    if not result["boundsByNeighborhood"]:
        raise ValueError(f"No se encontraron barrios costeros en {city}.")
    if regional_padding:
        update_inland_water(city, db, wgs84_territory)
    (ROOT / city / "costa.json").write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{city}: {len(result['boundsByNeighborhood'])} barrios con margen de mar", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cities", nargs="+", choices=(*COASTAL_CRS, *INLAND_REGIONS))
    parser.add_argument("--duckdb-extensions", type=Path)
    args = parser.parse_args()
    options = {"extension_directory": args.duckdb_extensions.resolve().as_posix()} if args.duckdb_extensions else {}
    with duckdb.connect(config=options) as db:
        db.execute("INSTALL httpfs; INSTALL spatial; LOAD httpfs; LOAD spatial; SET s3_region = 'us-west-2'")
        for city in args.cities:
            update_city(city, db)


if __name__ == "__main__":
    main()
