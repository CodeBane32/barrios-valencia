import { italianRegions } from './italian-regions';
import { spanishRegions } from './spanish-regions';
import type { CityDefinition, CountryId } from './types';

export const countryNames: Record<CountryId, string> = { espana: 'España', italia: 'Italia' };

const countryData = {
  espana: {
    regions: spanishRegions,
    regionUnits: { singular: 'comunidad o ciudad autónoma', plural: 'comunidades y ciudades autónomas' },
    regionDescription: 'Localiza las 17 comunidades autónomas y las ciudades autónomas de Ceuta y Melilla.',
    provinceDescription: 'Localiza las provincias de España en el mapa.',
    boundarySource: { label: 'Obra derivada de Unidades Administrativas del IGN · CC BY 4.0 · ign.es', href: 'https://api-features.ign.es/collections/administrativeunit' },
  },
  italia: {
    regions: italianRegions,
    regionUnits: { singular: 'región', plural: 'regiones' },
    regionDescription: 'Localiza las regiones de Italia en el mapa.',
    provinceDescription: 'Localiza las provincias y las unidades equivalentes del Istat.',
    boundarySource: { label: 'Istat · Límites administrativos · CC BY 4.0', href: 'https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/' },
  },
};

function makeCountryMaps(country: CountryId): CityDefinition[] {
  const { regions, regionUnits, regionDescription, provinceDescription, boundarySource } = countryData[country];
  const countryName = countryNames[country];
  const regionTitle = `${regionUnits.plural[0].toUpperCase()}${regionUnits.plural.slice(1)} de ${countryName}`;
  const common = {
    coastal: true,
    attribution: [boundarySource, { label: 'Natural Earth · Agua y carreteras', href: 'https://www.naturalearthdata.com/about/terms-of-use/' }],
  };
  const provinceUnits = { singular: 'provincia', plural: 'provincias', description: provinceDescription, feminine: true };
  return [
    {
      ...common,
      id: `${country}-regiones`,
      name: regionTitle,
      title: regionTitle,
      administrative: { country, level: 'regiones' },
      units: { ...regionUnits, description: regionDescription, feminine: true },
    },
    {
      ...common,
      id: `${country}-provincias`,
      name: `Provincias de ${countryName}`,
      title: `Provincias de ${countryName}`,
      administrative: { country, level: 'provincias' },
      units: provinceUnits,
    },
    ...regions.map(({ code, name }): CityDefinition => ({
      ...common,
      id: `${country}-provincias-${code}`,
      name,
      title: `Provincias de ${name}`,
      administrative: { country, level: 'provincias', regionCode: code },
      units: provinceUnits,
    })),
  ];
}

export const nationalMaps = [...makeCountryMaps('espana'), ...makeCountryMaps('italia')];
