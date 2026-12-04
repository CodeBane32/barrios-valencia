"""Build local, unlabelled street layers from Overture transportation data."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from math import asinh, atan, degrees, floor, pi, radians, sinh, tan
from pathlib import Path
from subprocess import check_output

import duckdb
from shapely import STRtree, covers, from_wkb, intersection, intersects, line_merge, prepare, set_precision, union_all
from shapely.geometry import MultiLineString, box, mapping, shape


ROOT = Path(__file__).resolve().parents[1] / "public" / "data"
RELEASE = "2026-11-18.0"
CATALOG = f"https://stac.overturemaps.org/{RELEASE}/transportation/segment/collection.json"
MAIN_ROADS = ("motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link", "trunk_link",
              "primary_link", "secondary_link", "tertiary_link")
LOCAL_STREETS = ("residential", "living_street", "unclassified", "road", "pedestrian")
OVERVIEW_ROADS = ("motorway", "trunk", "primary", "motorway_link", "trunk_link", "primary_link")
ATTRIBUTION = "© OpenStreetMap contributors, Overture Maps Foundation · ODbL 1.0"
DETAIL_ZOOM = 11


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


def fetch_segments(db, territory, files):
    west, south, east, north = territory.bounds
    intersecting_files = [url for bounds, url in files if bounds.intersects(territory.envelope)]
    return db.execute("""
        SELECT class, ST_AsWKB(geometry)
        FROM read_parquet(?)
        WHERE bbox.xmax >= ? AND bbox.xmin <= ? AND bbox.ymax >= ? AND bbox.ymin <= ?
          AND subtype = 'road' AND class IN ?
          AND list_contains(list_transform(sources, lambda source: source.dataset), 'OpenStreetMap')
        ORDER BY id
        """, [intersecting_files, west, east, south, north, MAIN_ROADS + LOCAL_STREETS]).fetchall()


def street_feature(geometry, major, tolerance=0.000035, **properties):
    merged = line_merge(MultiLineString([line for part in geometry for line in lines(part)]))
    simplified = set_precision(merged.simplify(tolerance, preserve_topology=True), 1e-5)
    if simplified.is_empty:
        return None
    return {
        "type": "Feature", "properties": {"major": major, **properties},
        "geometry": mapping(MultiLineString(list(lines(simplified)))),
    }


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def write_streets(path, features):
    write_json(path, {"type": "FeatureCollection", "attribution": ATTRIBUTION, "features": features})


def write_city(folder, rows, territory):
    features = []
    for major, classes in ((False, LOCAL_STREETS), (True, MAIN_ROADS)):
        raw = from_wkb([wkb for category, wkb in rows if category in classes])
        clipped = intersection(raw, territory)
        feature = street_feature(clipped, major)
        if not feature:
            raise ValueError(f"No se encontraron {'vías principales' if major else 'calles locales'} para {folder.name}.")
        features.append(feature)
    write_streets(folder / "calles.geojson", features)


def tile_x(lon):
    return floor((lon + 180) / 360 * 2 ** DETAIL_ZOOM)


def tile_y(lat):
    return floor((1 - asinh(tan(radians(lat))) / pi) / 2 * 2 ** DETAIL_ZOOM)


def tile_bounds(x, y):
    size = 2 ** DETAIL_ZOOM
    west = x / size * 360 - 180
    east = (x + 1) / size * 360 - 180
    north = degrees(atan(sinh(pi * (1 - 2 * y / size))))
    south = degrees(atan(sinh(pi * (1 - 2 * (y + 1) / size))))
    return box(west, south, east, north)


def write_detail(folder, bounds, groups):
    trees = [(major, STRtree(geometry)) for major, geometry in groups]
    west, south, east, north = bounds
    for x in range(tile_x(west), tile_x(east) + 1):
        for y in range(tile_y(north), tile_y(south) + 1):
            tile = tile_bounds(x, y)
            features = []
            for major, tree in trees:
                candidates = tree.geometries[tree.query(tile, predicate="intersects")]
                if feature := street_feature(intersection(candidates, tile), major):
                    features.append(feature)
            if features:
                key = f"{x}-{y}"
                write_streets(folder / f"{key}.geojson", features)
                yield key


def clip_streets(geometry, territory):
    within_extent = geometry[intersects(territory, geometry)]
    crosses_boundary = ~covers(territory, within_extent)
    within_extent[crosses_boundary] = intersection(within_extent[crosses_boundary], territory)
    return within_extent


def write_region(folder, rows, neighborhoods):
    provinces = {}
    for feature in neighborhoods:
        provinces.setdefault(feature["properties"]["id"][:2], []).append(shape(feature["geometry"]))

    overview = []
    tiles = {}
    source = [from_wkb([wkb for category, wkb in rows if category in classes]) for classes in (
        LOCAL_STREETS, tuple(category for category in MAIN_ROADS if category not in OVERVIEW_ROADS), OVERVIEW_ROADS,
    )]
    for code, polygons in sorted(provinces.items()):
        territory = union_all(polygons)
        prepare(territory)
        local, secondary, main = [clip_streets(geometry, territory) for geometry in source]
        if feature := street_feature(main, True, 0.0002, provinceCode=code):
            overview.append(feature)
        detail_folder = folder / "calles" / code
        detail_folder.mkdir(parents=True, exist_ok=True)
        for key in write_detail(detail_folder, territory.bounds, ((False, local), (True, secondary))):
            tiles.setdefault(key, []).append(code)
    if not overview or not tiles:
        raise ValueError(f"No hay una red de calles completa para {folder.name}.")
    write_streets(folder / "calles.geojson", overview)
    write_json(folder / "calles" / "indice.json", {"zoom": DETAIL_ZOOM, "tiles": tiles})
    print(f"{folder.name}: {len(overview)} capas de vías principales, {sum(map(len, tiles.values()))} archivos de detalle", flush=True)


def update_city(city, db, files, municipalities):
    folder = ROOT / city
    features = json.loads((folder / "barrios.geojson").read_bytes())["features"]
    territory = union_all([shape(feature["geometry"]) for feature in features])
    rows = fetch_segments(db, territory, files)
    print(f"{city}: {len(rows):,} tramos de origen", flush=True)
    if municipalities:
        write_region(folder, rows, features)
    else:
        write_city(folder, rows, territory)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cities", nargs="+")
    parser.add_argument("--municipalities", action="store_true", help="Generar un índice y archivos de detalle para provincias y comunidades.")
    parser.add_argument("--duckdb-extensions", type=Path)
    args = parser.parse_args()
    options = {"extension_directory": args.duckdb_extensions.resolve().as_posix()} if args.duckdb_extensions else {}
    files = available_files()
    with duckdb.connect(config=options) as db:
        db.execute("INSTALL httpfs; INSTALL spatial; LOAD httpfs; LOAD spatial;")
        for city in args.cities:
            update_city(city, db, files, args.municipalities)


if __name__ == "__main__":
    main()
