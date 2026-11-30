import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';

export type NeighborhoodCollection = FeatureCollection<
  Polygon | MultiPolygon,
  { id: string; nombre: string }
>;
