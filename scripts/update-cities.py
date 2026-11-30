"""Refresh the Barcelona, Sevilla and Zaragoza game maps from open data."""

import argparse
import json
from math import hypot
from pathlib import Path
from subprocess import check_output
from urllib.parse import urlencode

from pyproj import Transformer
from shapely import force_2d, from_wkt, get_parts, make_valid, transform, union_all
from shapely.geometry import MultiPolygon, Polygon, box, mapping, shape


ROOT = Path(__file__).resolve().parents[1]
BCN_BARRIOS = (
    "https://opendata-ajuntament.barcelona.cat/data/dataset/808daafa-d9ce-48c0-925a-fa5afdb1ed41"
    "/resource/75197dfe-0306-4c5e-9643-34948af07fb6/download"
)
BCN_AGUA = (
    "https://maps.icgc.cat/vector03/rest/services/RTT/"
    "Referencial_Topogr%C3%A0fic_Territorial/MapServer/13"
)
SEV_BARRIOS = "https://map4.urbanismosevilla.org/sci/rest/services/Descarga/MapaDescarga/MapServer/8"
SEV_AGUA = "https://map1.urbanismosevilla.org/TeamRocket01/rest/services/CARTO2D/CARTOGU_WGS84/MapServer/10"
ZAR_WFS = "https://idezar-sig.zaragoza.es/servicios/geoserver"
CITY_COUNTS = {"barcelona": 73, "sevilla": 108, "zaragoza": 29}
UTM = {"barcelona": 25831, "sevilla": 25830, "zaragoza": 25830}

# The catalog gives the official spelling where the WFS uses abbreviated names.
ZAR_NAMES = {
    "4": "La Almozara",
    "9": "La Cartuja Baja",
    "11": "Oliver-Valdefierro",
    "14": "Actur-Rey Fernando",
    "18": "San Juan de Mozarrifar",
    "24": "Venta del Olivar",
    "29": "Sur",
}


def arcgis(layer, fields, **options):
    params = {"where": "1=1", "outFields": fields, "outSR": "4326", "f": "geojson"}
    return f"{layer}/query?{urlencode(params | options)}"


def wfs(workspace, layer):
    query = urlencode({
        "service": "WFS", "version": "2.0.0", "request": "GetFeature",
        "typeNames": f"{workspace}:{layer}", "outputFormat": "application/json",
        "srsName": "EPSG:4326",
    })
    return f"{ZAR_WFS}/{workspace}/wfs?{query}"


def read_source(source_dir, filename, url):
    if source_dir is None:
        data = json.loads(check_output(["curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "60", url]))
    else:
        data = json.loads((source_dir / filename).read_text(encoding="utf-8-sig"))
    if isinstance(data, dict) and (data.get("error") or data.get("exceededTransferLimit")):
        raise ValueError(f"No se recibió una descarga completa de {filename}.")
    return data


def polygon_parts(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif geometry.geom_type in {"MultiPolygon", "GeometryCollection"}:
        for part in get_parts(geometry):
            yield from polygon_parts(part)


def polygonal(geometry):
    parts = list(polygon_parts(make_valid(force_2d(geometry))))
    if not parts:
        raise ValueError("Se esperaba una superficie poligonal.")
    return union_all(parts)


def feature(geometry, **properties):
    return {"type": "Feature", "properties": properties, "geometry": mapping(geometry)}


def extend_barcelona_sea(surface, east):
    # Keep the ICGC shoreline and harbor holes. Replace the offshore sheet
    # edges with a closure well east of the game map.
    points = list(surface.exterior.coords)[:-1]
    project = Transformer.from_crs(4326, UTM["barcelona"], always_xy=True).transform
    meters = list(zip(*project(*zip(*points))))
    offshore_edges = [
        i for i, ((x1, y1), (x2, y2)) in enumerate(zip(meters, meters[1:] + meters[:1]))
        if hypot(x2 - x1, y2 - y1) > 1000
    ]
    if len(offshore_edges) < 2:
        raise ValueError("No se pudo identificar el cierre de la lámina marina de Barcelona.")

    consecutive = list(zip(offshore_edges, offshore_edges[1:] + offshore_edges[:1]))
    last_offshore, first_offshore = max(consecutive, key=lambda edges: (edges[1] - edges[0]) % len(points))
    start = (last_offshore + 1) % len(points)
    shoreline = (points + points)[start:start + ((first_offshore - start) % len(points)) + 1]
    expanded = polygonal(Polygon([*shoreline, (east, shoreline[-1][1]), (east, shoreline[0][1])], surface.interiors))
    south, north = sorted((shoreline[0][1], shoreline[-1][1]))
    west, _, offshore, _ = surface.bounds
    coastal_water = polygonal(surface).intersection(box(west, south, offshore, north))
    if not coastal_water.area or expanded.intersection(coastal_water).area < 0.99 * coastal_water.area:
        raise ValueError("Cambió la geometría de la costa de Barcelona. Revisa sus bordes antes de actualizarla.")
    return expanded


def barcelona(read):
    rows = read("barcelona-barris.json", BCN_BARRIOS)
    neighborhoods = [
        feature(polygonal(from_wkt(row["geometria_wgs84"])), id=row["codi_barri"], nombre=row["nom_barri"].strip())
        for row in rows
    ]
    water = read("bcn-water.json", arcgis(
        BCN_AGUA, "tipus", where="tipus NOT IN ('pis')",
        geometry="2.06,41.30,2.24,41.48", inSR="4326", geometryType="esriGeometryEnvelope",
    ))
    inland = [shape(item["geometry"]) for item in water["features"] if item["properties"]["tipus"] != "mar"]
    sea = read("bcn-sea.json", arcgis(
        BCN_AGUA, "tipus,SHAPE_Area", where="tipus = 'mar'",
        geometry="1.85,41.10,2.55,41.65", inSR="4326", geometryType="esriGeometryEnvelope",
    ))
    surfaces = [(shape(item["geometry"]), item["properties"]["SHAPE_Area"]) for item in sea["features"]]
    east = max(surface.bounds[2] for surface, _ in surfaces) + 1
    return neighborhoods, inland, [
        extend_barcelona_sea(surface, east) if area >= 100000 else surface
        for surface, area in surfaces
    ]


def sevilla(read):
    barrios = read("sevilla.json", arcgis(SEV_BARRIOS, "FID,BARRIO"))
    neighborhoods = [
        feature(polygonal(shape(item["geometry"])), id=str(item["properties"]["FID"]), nombre=item["properties"]["BARRIO"].strip())
        for item in barrios["features"]
    ]
    water = read("sevilla-water.json", arcgis(SEV_AGUA, "FID", f="json"))
    rings = [item["geometry"]["rings"] for item in water["features"]]
    if water["spatialReference"]["wkid"] != 4326 or any(len(surface) != 1 for surface in rings):
        raise ValueError("Se esperaba un anillo por superficie de agua en coordenadas WGS 84.")
    return neighborhoods, [Polygon(surface[0]) for surface in rings], []


def zaragoza(read):
    barrios = read("zaragoza.json", wfs("urbanismo", "Juntas_Municipales_Vecinales"))
    neighborhoods = []
    for item in barrios["features"]:
        props = item["properties"]
        if props["estado"] == "BAJA":
            continue
        code = props["codigo"]
        name = ZAR_NAMES.get(code, props["nombre"].strip().title())
        neighborhoods.append(feature(polygonal(shape(item["geometry"])), id=code, nombre=name))
    rivers = read("zaragoza-water.json", wfs("idezar_base", "Rios_carto1000_2010"))
    ponds = read("zaragoza-minor-water.json", wfs("urbanismo", "IDEZar_Zona_Menor_Agua"))
    return neighborhoods, [shape(item["geometry"]) for item in rivers["features"] + ponds["features"]], []


def prepare_water(city, water, sea, neighborhoods):
    to_meters = Transformer.from_crs(4326, UTM[city], always_xy=True).transform
    to_wgs84 = Transformer.from_crs(UTM[city], 4326, always_xy=True).transform

    territory = union_all([
        polygonal(transform(shape(item["geometry"]), to_meters, interleaved=False))
        for item in neighborhoods
    ])
    def surfaces(source):
        return union_all([
            polygon.simplify(2, preserve_topology=True)
            for geometry in source
            for polygon in polygon_parts(make_valid(transform(force_2d(geometry), to_meters, interleaved=False)))
        ])

    parts = list(polygon_parts(surfaces(water).intersection(territory).union(surfaces(sea))))
    if not parts:
        raise ValueError(f"No hay superficies de agua dentro del mapa de {city}.")
    geometry = parts[0] if len(parts) == 1 else MultiPolygon(parts)
    return feature(transform(geometry, to_wgs84, interleaved=False), stroke=False)


def write_collection(destination, features):
    destination.write_text(
        '{"type":"FeatureCollection","features":[\n'
        + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
        + "\n]}\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("city", choices=CITY_COUNTS)
    parser.add_argument("--source-dir", type=Path, help="Usar descargas locales con los nombres indicados en DATA.md.")
    args = parser.parse_args()
    providers = {"barcelona": barcelona, "sevilla": sevilla, "zaragoza": zaragoza}

    def read(filename, url):
        return read_source(args.source_dir, filename, url)

    neighborhoods, source_water, sea = providers[args.city](read)
    expected = CITY_COUNTS[args.city]
    ids = {item["properties"]["id"] for item in neighborhoods}
    names = {item["properties"]["nombre"] for item in neighborhoods}
    if len(neighborhoods) != expected or len(ids) != expected or len(names) != expected or not all(ids) or not all(names):
        raise ValueError(f"Se esperaban {expected} nombres y códigos distintos en {args.city}. Revisa la fuente.")
    water = prepare_water(args.city, source_water, sea, neighborhoods)
    destination = ROOT / "public" / "data" / args.city
    destination.mkdir(parents=True, exist_ok=True)
    write_collection(destination / "barrios.geojson", sorted(neighborhoods, key=lambda item: int(item["properties"]["id"])))
    write_collection(destination / "agua.geojson", [water])
    print(f"{args.city}: {expected} límites y capa de agua guardados.")


if __name__ == "__main__":
    main()
