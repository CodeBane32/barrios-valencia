import { overtureSource } from './additional-cities';
import type { CityDefinition } from './types';

const units = { singular: 'municipio', plural: 'municipios' };
const provinceUnits = { ...units, description: 'Elige las zonas de la provincia y localiza sus municipios en el mapa.' };
const attribution = [
  { label: 'Institut Cartogràfic Valencià · Municipios', href: 'https://dadesobertes.gva.es/dataset/delimitacion-territorial-municipios-de-la-comunitat-valenciana' },
  overtureSource,
];

export const valencianCommunity = {
  id: 'comunitat-valenciana',
  name: 'Comunitat Valenciana',
  title: 'Municipios de la Comunitat Valenciana',
  coastal: true,
  municipalities: { scope: 'community' },
  units: { ...units, description: 'Elige las zonas de la partida y localiza sus municipios en el mapa.' },
  attribution,
} satisfies CityDefinition;

export const valencianProvinces: readonly CityDefinition[] = [
  { id: 'alicante-provincia', name: 'Alicante / Alacant', provinceCode: '03' },
  { id: 'castellon-provincia', name: 'Castellón / Castelló', provinceCode: '12' },
  { id: 'valencia-provincia', name: 'Valencia / València', provinceCode: '46' },
].map(({ id, name, provinceCode }) => ({
  id,
  name,
  coastal: true,
  municipalities: { scope: 'province', dataId: valencianCommunity.id, provinceCode },
  units: provinceUnits,
  attribution,
}));

export const inlandProvinces: readonly CityDefinition[] = [
  { id: 'ciudad-real-provincia', name: 'Ciudad Real', provinceCode: '13' },
  { id: 'cuenca-provincia', name: 'Cuenca', provinceCode: '16' },
  { id: 'guadalajara-provincia', name: 'Guadalajara', provinceCode: '19' },
].map(({ id, name, provinceCode }) => ({
  id,
  name,
  municipalities: { scope: 'province', provinceCode },
  units: provinceUnits,
  attribution: [
    { label: 'Obra derivada de Unidades Administrativas del IGN · CC BY 4.0 · ign.es', href: 'https://api-features.ign.es/collections/administrativeunit' },
    overtureSource,
  ],
}));
