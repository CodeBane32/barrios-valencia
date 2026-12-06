import { italianRegions } from './italian-regions';
import type { CityDefinition } from './types';

const attribution = [
  { label: 'Istat · Límites administrativos · CC BY 4.0', href: 'https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/' },
  { label: 'Natural Earth · Agua y carreteras', href: 'https://www.naturalearthdata.com/about/terms-of-use/' },
];

const provinceUnits = {
  singular: 'provincia',
  plural: 'provincias',
  description: 'Localiza las provincias y las unidades equivalentes del Istat.',
  feminine: true,
};

export const italianRegionMap = {
  id: 'italia-regiones',
  name: 'Regiones de Italia',
  title: 'Regiones de Italia',
  italy: { level: 'regions' },
  coastal: true,
  units: { singular: 'región', plural: 'regiones', description: 'Localiza las regiones de Italia en el mapa.', feminine: true },
  attribution,
} satisfies CityDefinition;

export const italianProvinceMap = {
  id: 'italia-provincias',
  name: 'Provincias de Italia',
  title: 'Provincias de Italia',
  italy: { level: 'provinces' },
  coastal: true,
  units: provinceUnits,
  attribution,
} satisfies CityDefinition;

export const italianNationalMaps = [italianRegionMap, italianProvinceMap];

export const italianProvincialRegions: readonly CityDefinition[] = italianRegions.map(({ code, name }) => ({
  id: `italia-provincias-${code}`,
  name,
  title: `Provincias de ${name}`,
  italy: { level: 'provinces', regionCode: code },
  coastal: true,
  units: provinceUnits,
  attribution,
}));
