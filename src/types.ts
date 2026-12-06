import type { FeatureCollection, MultiLineString, MultiPolygon, Polygon } from 'geojson';

export type NeighborhoodCollection = FeatureCollection<
  Polygon | MultiPolygon,
  { id: string; nombre: string; island?: string; regionCode?: string }
>;

export type WaterCollection = FeatureCollection<Polygon | MultiPolygon, { stroke?: boolean }>;
export type StreetProperties = { major: boolean; provinceCode?: string; regionCode?: string };
export type StreetCollection = FeatureCollection<MultiLineString, StreetProperties>;

export interface StreetDetailIndex {
  zoom: number;
  tiles: Record<string, string[]>;
}

export interface StreetDetails extends StreetDetailIndex {
  baseUrl: string;
  provinceCode?: string;
}

export interface CoastData {
  boundsByNeighborhood: Record<string, [west: number, south: number, east: number, north: number]>;
  sea?: WaterCollection;
}

export interface CityOverview {
  centerNeighborhoodId?: string;
  omitNeighborhoodIds?: readonly string[];
  fullscreenScale?: number;
}

export interface ZoneCut {
  longitude: number;
  latitude: number;
}

export interface IslandGroup {
  id: string;
  label: string;
}

export type CountryId = 'espana' | 'italia';
export type GameMode = 'regiones' | 'provincias' | 'municipios' | 'barrios';

export interface CityDefinition {
  id: string;
  name: string;
  title?: string;
  municipalities?: { scope: 'community' } | { scope: 'province'; dataId?: string; provinceCode: string };
  administrative?: { country: CountryId; level: 'regiones' | 'provincias'; regionCode?: string };
  coastal?: boolean;
  units?: {
    singular: string;
    plural: string;
    description: string;
    feminine?: boolean;
  };
  overview?: CityOverview;
  zoneCut?: ZoneCut;
  islandGroups?: readonly IslandGroup[];
  attribution: readonly { label: string; href: string }[];
}

export interface CityData {
  city: CityDefinition;
  neighborhoods: NeighborhoodCollection;
  water: WaterCollection;
  streets: StreetCollection;
  streetDetails?: StreetDetails;
  coast?: CoastData;
}
