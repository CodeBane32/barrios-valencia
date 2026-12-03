import { waterSource } from './additional-cities';
import type { CityDefinition } from './types';

const units = { singular: 'municipio', plural: 'municipios' };
const attribution = [
  { label: 'Institut Cartogràfic Valencià · Municipios', href: 'https://dadesobertes.gva.es/dataset/delimitacion-territorial-municipios-de-la-comunitat-valenciana' },
  waterSource,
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
  units: { ...units, description: 'Elige las zonas de la provincia y localiza sus municipios en el mapa.' },
  attribution,
}));
