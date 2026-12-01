import { additionalCities } from './additional-cities';
import type { CityData, CityDefinition, NeighborhoodCollection, WaterCollection } from './types';

export const cities: readonly CityDefinition[] = [
  {
    id: 'valencia',
    name: 'València',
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
    ],
  },
  {
    id: 'madrid',
    name: 'Madrid',
    attribution: [
      { label: 'Ayuntamiento de Madrid · Barrios', href: 'https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=422fa235-762b-11e9-861d-ecb1d753f6e8' },
      { label: 'Ayuntamiento de Madrid · Masas de agua', href: 'https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=GRANDES_AREAS_INFRAESTRUCTURAS' },
    ],
  },
  {
    id: 'barcelona',
    name: 'Barcelona',
    attribution: [
      { label: 'Ajuntament de Barcelona · CC BY 4.0', href: 'https://datos.gob.es/es/catalogo/l01080193-unidades-administrativas-de-la-ciudad-de-barcelona' },
      { label: 'ICGC · Hidrografía · CC BY 4.0', href: 'https://www.icgc.cat/es/Geoinformacion-y-mapas/Datos-y-productos/Geoinformacion-cartografica/Referencial-Topografico-Territorial' },
    ],
  },
  {
    id: 'sevilla',
    name: 'Sevilla',
    attribution: [
      { label: 'Gerencia de Urbanismo y Medio Ambiente de Sevilla', href: 'https://www.urbanismosevilla.org/areas/sostenibilidad-innovacion/ide/geoportal-2' },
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
    ],
  },
  ...additionalCities,
];

export const citiesByName = [...cities].sort((a, b) => a.name.localeCompare(b.name, 'es'));

export function cityTitle(city: CityDefinition): string {
  const units = city.units?.plural ?? 'barrios';
  return `${units[0].toUpperCase()}${units.slice(1)} de ${city.name}`;
}

export async function loadCity(city: CityDefinition, signal: AbortSignal): Promise<CityData> {
  async function loadCollection<T>(file: string): Promise<T> {
    const response = await fetch(`${import.meta.env.BASE_URL}data/${city.id}/${file}.geojson`, { signal });
    if (!response.ok) throw new Error(`${city.id}/${file}: HTTP ${response.status}`);
    const collection = await response.json();
    if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      throw new Error(`La capa ${file} de ${city.name} no es una colección GeoJSON.`);
    }

    return collection;
  }

  const [neighborhoods, water] = await Promise.all([
    loadCollection<NeighborhoodCollection>('barrios'),
    loadCollection<WaterCollection>('agua'),
  ]);
  if (!neighborhoods.features.length) throw new Error(`El mapa de ${city.name} está vacío.`);

  return { city, neighborhoods, water };
}
