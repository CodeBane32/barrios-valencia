"""Build local, unlabelled street layers from Overture transportation data."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from subprocess import check_output

import duckdb
from shapely import from_wkb, intersection, line_merge, set_precision, union_all
from shapely.geometry import MultiLineString, box, mapping, shape


ROOT = Path(__file__).resolve().parents[1] / "public" / "data"
RELEASE = "2026-11-18.0"
CATALOG = f"https://stac.overturemaps.org/{RELEASE}/transportation/segment/collection.json"
MAIN_ROADS = ("motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link", "trunk_link",
              "primary_link", "secondary_link", "tertiary_link")
LOCAL_STREETS = ("residential", "living_street", "unclassified", "road", "pedestrian")


def get_json(url):
    return json.loads(check_output([
        "curl", "--fail", "--silent", "--show-error", "--location", "--retry", "2", "--max-time", "30", url,
    ]))


def available_files():
    links = [link["href"] for link in get_json(CATALOG)["links"] if link["rel"] == "item"]
    with ThreadPoolExecutor(max_workers=10) as pool:
        return [(box(*item["bbox"]), item["assets"]["aws"]["href"]) for item in pool.map(get_json, links)]


def lines(geometry):
    if not geometry.is_empty:
        if geometry.geom_type == "LineString":
            yield geometry
        elif geometry.geom_type in {"MultiLineString", "GeometryCollection"}:
            for part in geometry.geoms:
                yield from lines(part)


def update_city(city, db, files):
    folder = ROOT / city
    collection = json.loads((folder / "barrios.geojson").read_bytes())
    territory = union_all([shape(feature["geometry"]) for feature in collection["features"]])
    west, south, east, north = territory.bounds
    intersecting_files = [url for bounds, url in files if bounds.intersects(territory.envelope)]
    rows = db.execute("""
        SELECT class, ST_AsWKB(geometry)
        FROM read_parquet(?)
        WHERE bbox.xmax >= ? AND bbox.xmin <= ? AND bbox.ymax >= ? AND bbox.ymin <= ?
          AND subtype = 'road' AND class IN ?
          AND list_contains(list_transform(sources, lambda source: source.dataset), 'OpenStreetMap')
        ORDER BY id
        """, [intersecting_files, west, east, south, north, MAIN_ROADS + LOCAL_STREETS]).fetchall()
    features = []
    for major, classes in ((False, LOCAL_STREETS), (True, MAIN_ROADS)):
        raw = from_wkb([wkb for category, wkb in rows if category in classes])
        clipped = intersection(raw, territory)
        merged = line_merge(MultiLineString([line for geometry in clipped for line in lines(geometry)]))
        simplified = set_precision(merged.simplify(0.000035, preserve_topology=True), 1e-5)
        street_lines = list(lines(simplified))
        if not street_lines:
            raise ValueError(f"No se encontraron {'vías principales' if major else 'calles locales'} para {city}.")
        features.append({
            "type": "Feature", "properties": {"major": major}, "geometry": mapping(MultiLineString(street_lines)),
        })

    output = {"type": "FeatureCollection", "attribution": "© OpenStreetMap contributors, Overture Maps Foundation · ODbL 1.0",
              "features": features}
    destination = folder / "calles.geojson"
    destination.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{city}: {len(rows)} tramos de origen, {destination.stat().st_size:,} bytes", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cities", nargs="+")
    parser.add_argument("--duckdb-extensions", type=Path)
    args = parser.parse_args()
    options = {"extension_directory": args.duckdb_extensions.resolve().as_posix()} if args.duckdb_extensions else {}
    files = available_files()
    with duckdb.connect(config=options) as db:
        db.execute("INSTALL httpfs; INSTALL spatial; LOAD httpfs; LOAD spatial;")
        for city in args.cities:
            update_city(city, db, files)


if __name__ == "__main__":
    main()
