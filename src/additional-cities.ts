import type { CityDefinition } from './types';

export const overtureSource = {
  label: '© OpenStreetMap contributors, Overture Maps Foundation · ODbL',
  href: 'https://www.openstreetmap.org/copyright',
};

const asturiasSource = {
  label: 'SADEI · Barrios urbanos de Asturias',
  href: 'https://sadei.es/sadei/metodos-y-documentacion/mapas_125_1_ap.html',
};

export const additionalCities = [
  {
    id: 'canarias',
    name: 'Canarias',
    municipalities: { scope: 'community' },
    coastal: true,
    units: {
      singular: 'municipio',
      plural: 'municipios',
      description: 'Juega en todo el archipiélago o elige las islas que quieras practicar.',
    },
    islandGroups: [
      { id: 'el-hierro', label: 'El Hierro' },
      { id: 'la-palma', label: 'La Palma' },
      { id: 'la-gomera', label: 'La Gomera' },
      { id: 'tenerife', label: 'Tenerife' },
      { id: 'gran-canaria', label: 'Gran Canaria' },
      { id: 'fuerteventura', label: 'Fuerteventura' },
      { id: 'lanzarote', label: 'Lanzarote y La Graciosa' },
    ],
    attribution: [
      { label: 'Obra derivada de Unidades Administrativas del IGN · CC BY 4.0', href: 'https://api-features.ign.es/collections/administrativeunit' },
      overtureSource,
    ],
  },
  {
    id: 'malaga',
    name: 'Málaga',
    coastal: true,
    attribution: [
      { label: 'Ayuntamiento de Málaga · CC BY 4.0', href: 'https://datosabiertos.malaga.eu/dataset/c69dbf90-a9df-462f-805b-ec8d173b562e' },
      overtureSource,
    ],
  },
  {
    id: 'murcia',
    name: 'Murcia',
    units: {
      singular: 'barrio o pedanía',
      plural: 'barrios y pedanías',
      description: 'Elige entre los 28 barrios y las 55 pedanías de la capa municipal.',
    },
    attribution: [
      { label: 'Ayuntamiento de Murcia · Barrios y pedanías', href: 'https://sitam.murcia.es/server/rest/services/pedanias_barrios_WFS_V2/MapServer/10' },
      overtureSource,
    ],
  },
  {
    id: 'las-palmas',
    name: 'Las Palmas de Gran Canaria',
    coastal: true,
    attribution: [
      { label: 'Ayuntamiento de Las Palmas de Gran Canaria', href: 'https://datosabiertos.laspalmasgc.es/resource/?ds=callejero-municipal&id=07d4301f-c211-4ea0-9021-a9c63ab0b8a5' },
      overtureSource,
    ],
  },
  {
    id: 'bilbao',
    name: 'Bilbao',
    attribution: [
      { label: 'Eustat y Gobierno Vasco · Barrios estadísticos', href: 'https://datos.gob.es/es/catalogo/a16003011-limites-estadisticos-de-la-comunidad-autonoma-del-pais-vasco' },
      overtureSource,
    ],
  },
  {
    id: 'valladolid',
    name: 'Valladolid',
    attribution: [
      { label: 'Ayuntamiento de Valladolid · Barrios', href: 'https://gisava.valladolid.es/server/rest/services/Barrios_y_Subzonas_de_Valladolid/MapServer/0' },
      overtureSource,
    ],
  },
  {
    id: 'gijon',
    name: 'Gijón',
    coastal: true,
    units: {
      singular: 'barrio',
      plural: 'barrios',
      description: 'Elige las zonas de juego entre los 27 barrios urbanos del mapa de SADEI.',
    },
    attribution: [asturiasSource, overtureSource],
  },
  {
    id: 'oviedo',
    name: 'Oviedo',
    units: {
      singular: 'barrio',
      plural: 'barrios',
      description: 'Elige las zonas de juego entre los 29 barrios urbanos del mapa de SADEI.',
    },
    attribution: [asturiasSource, overtureSource],
  },
  {
    id: 'coruna',
    name: 'A Coruña',
    coastal: true,
    units: {
      singular: 'barrio o sector',
      plural: 'barrios y sectores',
      description: 'Juega con los barrios y sectores del mapa municipal, incluidas las zonas portuarias.',
    },
    attribution: [
      { label: 'Concello da Coruña · Barrios y sectores', href: 'https://ide.coruna.gal/server/rest/services/Publica/CB_DIVISIONES_ADMINISTRATIVAS/MapServer/3' },
      overtureSource,
    ],
  },
  {
    id: 'pamplona',
    name: 'Pamplona',
    attribution: [
      { label: 'Ayuntamiento de Pamplona / Iruñeko Udala', href: 'https://datosabiertos.navarra.es/dataset/spapamplona_urba_pol_barrios' },
      overtureSource,
    ],
  },
  {
    id: 'donostia',
    name: 'Donostia / San Sebastián',
    coastal: true,
    attribution: [
      { label: 'Donostiako Udala / Ayuntamiento de San Sebastián', href: 'https://www.donostia.eus/datosabiertos/catalogo/mapa_auzoak' },
      overtureSource,
    ],
  },
] satisfies readonly CityDefinition[];
