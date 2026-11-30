import type { NeighborhoodCollection } from './types';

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

export function groupNeighborhoods(data: NeighborhoodCollection) {
  const zones = zoneLabels.map((zone) => ({ ...zone, neighborhoodIds: new Set<string>() }));

  // These two cuts put 21 to 23 neighborhoods in each geographic quadrant.
  const dividingLongitude = -0.37558;
  const dividingLatitude = 39.47096;
  for (const { properties, geometry } of data.features) {
    const [longitude, latitude] = centroid(geometry);
    const north = latitude >= dividingLatitude;
    const west = longitude < dividingLongitude;
    const index = (north ? 0 : 2) + (west ? 0 : 1);
    zones[index].neighborhoodIds.add(properties.id);
  }

  return zones;
}
