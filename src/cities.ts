import { additionalCities, overtureSource } from './additional-cities';
import { nationalMaps } from './country-maps';
import { inlandProvinces, valencianCommunity, valencianProvinces } from './municipality-maps';
import type { CityData, CityDefinition, CoastData, CountryId, GameMode, NeighborhoodCollection, StreetCollection, StreetDetailIndex, WaterCollection } from './types';

export const cities: readonly CityDefinition[] = [
  {
    id: 'valencia',
    name: 'València',
    coastal: true,
    overview: {
      centerNeighborhoodId: '012',
      omitNeighborhoodIds: ['193', '194', '195', '196'],
      fullscreenScale: 1.2,
    },
    zoneCut: { longitude: -0.37558, latitude: 39.47096 },
    attribution: [
      { label: 'Barrios de València · CC BY 4.0', href: 'https://opendata.vlci.valencia.es/dataset/barris-barrios' },
      { label: 'Espacios Verdes · CC BY 4.0', href: 'https://opendata.vlci.valencia.es/es/dataset/espais-verds-espacios-verdes' },
      { label: 'Confederación Hidrográfica del Júcar', href: 'https://www.chj.es/es-es/Organismo/Paginas/avisolegal.aspx' },
      overtureSource,
    ],
  },
  {
    id: 'madrid',
    name: 'Madrid',
    attribution: [
      { label: 'Ayuntamiento de Madrid · Barrios', href: 'https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=422fa235-762b-11e9-861d-ecb1d753f6e8' },
      { label: 'Ayuntamiento de Madrid · Masas de agua', href: 'https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=GRANDES_AREAS_INFRAESTRUCTURAS' },
      overtureSource,
    ],
  },
  {
    id: 'barcelona',
    name: 'Barcelona',
    coastal: true,
    attribution: [
      { label: 'Ajuntament de Barcelona · CC BY 4.0', href: 'https://datos.gob.es/es/catalogo/l01080193-unidades-administrativas-de-la-ciudad-de-barcelona' },
      { label: 'ICGC · Hidrografía · CC BY 4.0', href: 'https://www.icgc.cat/es/Geoinformacion-y-mapas/Datos-y-productos/Geoinformacion-cartografica/Referencial-Topografico-Territorial' },
      overtureSource,
    ],
  },
  {
    id: 'sevilla',
    name: 'Sevilla',
    attribution: [
      { label: 'Gerencia de Urbanismo y Medio Ambiente de Sevilla', href: 'https://www.urbanismosevilla.org/areas/sostenibilidad-innovacion/ide/geoportal-2' },
      overtureSource,
    ],
  },
  {
    id: 'zaragoza',
    name: 'Zaragoza',
    units: {
      singular: 'distrito o barrio',
      plural: 'distritos y barrios',
      description: 'Elige las zonas de juego entre los 15 distritos urbanos y los 14 barrios rurales.',
    },
    attribution: [
      { label: 'Ayuntamiento de Zaragoza · Juntas Municipales y Vecinales', href: 'https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/3964' },
      { label: 'Ayuntamiento de Zaragoza · Hidrografía', href: 'https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/6314' },
      overtureSource,
    ],
  },
  ...additionalCities,
  valencianCommunity,
  ...valencianProvinces,
  ...inlandProvinces,
  ...nationalMaps,
];

export const citiesByName = [...cities].sort((a, b) => a.name.localeCompare(b.name, 'es'));
export const countryModeDefaults: Record<CountryId, { regiones: string } & Partial<Record<GameMode, string>>> = {
  espana: { regiones: 'espana-regiones', provincias: 'espana-provincias', municipios: valencianCommunity.id, barrios: cities[0].id },
  italia: { regiones: 'italia-regiones', provincias: 'italia-provincias' },
};

export function cityTitle(city: CityDefinition): string {
  const units = city.units?.plural ?? 'barrios';
  return city.title ?? `${units[0].toUpperCase()}${units.slice(1)} de ${city.name}`;
}

export async function loadCity(city: CityDefinition, signal: AbortSignal): Promise<CityData> {
  const province = city.municipalities?.scope === 'province' ? city.municipalities : undefined;
  const regionCode = city.administrative?.regionCode;
  const dataId = city.administrative?.country ?? province?.dataId ?? city.id;
  const baseUrl = `${import.meta.env.BASE_URL}data/${dataId}/`;
  async function loadLocal(file: string): Promise<Response> {
    const response = await fetch(`${baseUrl}${file}`, { signal });
    if (!response.ok) throw new Error(`${city.id}/${file}: HTTP ${response.status}`);
    return response;
  }

  async function loadCollection<T>(file: string): Promise<T> {
    const response = await loadLocal(`${file}.geojson`);
    const collection = await response.json();
    if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      throw new Error(`La capa ${file} de ${city.name} no es una colección GeoJSON.`);
    }

    return collection;
  }

  const [collection, water, coast, streetCollection, detailIndex] = await Promise.all([
    loadCollection<NeighborhoodCollection>(city.administrative?.level === 'provincias' ? 'provincias' : 'barrios'),
    loadCollection<WaterCollection>('agua'),
    city.coastal ? loadLocal('costa.json').then((response): Promise<CoastData> => response.json()) : undefined,
    loadCollection<StreetCollection>('calles'),
    city.municipalities ? loadLocal('calles/indice.json').then((response): Promise<StreetDetailIndex> => response.json()) : undefined,
  ]);
  const neighborhoods = {
    ...collection,
    features: collection.features.filter(({ properties }) =>
      (!province || properties.id.startsWith(province.provinceCode)) && (!regionCode || properties.regionCode === regionCode)),
  };
  if (!neighborhoods.features.length) throw new Error(`El mapa de ${city.name} está vacío.`);

  const streets = {
    ...streetCollection,
    features: streetCollection.features.filter(({ properties }) =>
      (!province || properties.provinceCode === province.provinceCode) && (!regionCode || properties.regionCode === regionCode)),
  };
  const streetDetails = detailIndex && { ...detailIndex, baseUrl: `${baseUrl}calles/`, provinceCode: province?.provinceCode };

  return { city, neighborhoods, water, coast, streets, streetDetails };
}
