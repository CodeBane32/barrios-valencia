import type { IslandGroup, NeighborhoodCollection, ZoneCut } from './types';

const zoneLabels = [
  { id: 'noroeste', label: 'Noroeste' },
  { id: 'noreste', label: 'Noreste' },
  { id: 'suroeste', label: 'Suroeste' },
  { id: 'sureste', label: 'Sureste' },
] as const;

type Neighborhood = NeighborhoodCollection['features'][number];

function centroid(geometry: Neighborhood['geometry']): [number, number] {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let totalArea = 0;
  let longitude = 0;
  let latitude = 0;

  for (const polygon of polygons) {
    const [originX, originY] = polygon[0][0];
    for (const [index, ring] of polygon.entries()) {
      let twiceArea = 0;
      let momentX = 0;
      let momentY = 0;
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = [ring[i - 1][0] - originX, ring[i - 1][1] - originY];
        const [bx, by] = [ring[i][0] - originX, ring[i][1] - originY];
        const cross = ax * by - bx * ay;
        twiceArea += cross;
        momentX += (ax + bx) * cross;
        momentY += (ay + by) * cross;
      }
      if (twiceArea === 0) continue;

      const area = Math.abs(twiceArea) * (index === 0 ? 1 : -1);
      totalArea += area;
      longitude += area * (originX + momentX / (3 * twiceArea));
      latitude += area * (originY + momentY / (3 * twiceArea));
    }
  }

  return [longitude / totalArea, latitude / totalArea];
}

export function groupNeighborhoods(data: NeighborhoodCollection, cut?: ZoneCut, islands?: readonly IslandGroup[]) {
  if (islands) {
    const groups = islands.map((island) => ({ ...island, neighborhoodIds: new Set<string>() }));
    const byId = new Map(groups.map((group) => [group.id, group]));
    for (const { properties } of data.features) {
      const group = properties.island && byId.get(properties.island);
      if (!group) throw new Error(`El municipio ${properties.nombre} no tiene una isla de juego.`);
      group.neighborhoodIds.add(properties.id);
    }
    return groups;
  }

  const zones = zoneLabels.map((zone) => ({ ...zone, neighborhoodIds: new Set<string>() }));
  const neighborhoods = data.features.map(({ properties, geometry }) => {
    const [longitude, latitude] = centroid(geometry);
    return { id: properties.id, longitude, latitude };
  });

  if (cut) {
    for (const { id, longitude, latitude } of neighborhoods) {
      const north = latitude >= cut.latitude;
      const west = longitude < cut.longitude;
      const index = (north ? 0 : 2) + (west ? 0 : 1);
      zones[index].neighborhoodIds.add(id);
    }
    return zones;
  }

  // Split north/south first, then west/east within each half to balance the counts.
  neighborhoods.sort((a, b) => b.latitude - a.latitude || a.id.localeCompare(b.id));
  const middle = Math.ceil(neighborhoods.length / 2);
  const halves = [neighborhoods.slice(0, middle), neighborhoods.slice(middle)];
  for (const [index, half] of halves.entries()) {
    half.sort((a, b) => a.longitude - b.longitude || a.id.localeCompare(b.id));
    const westCount = Math.ceil(half.length / 2);
    for (const [rank, { id }] of half.entries()) {
      zones[index * 2 + (rank < westCount ? 0 : 1)].neighborhoodIds.add(id);
    }
  }

  return zones;
}
