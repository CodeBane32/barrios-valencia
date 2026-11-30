import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

const sourceUrl = new URL('https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/224/query');
sourceUrl.search = new URLSearchParams({
  where: '1=1',
  outFields: 'coddistbar',
  outSR: '4326',
  orderByFields: 'objectid',
  f: 'geojson',
});

// Padrón municipal de 2026, apartado 1.3. El código del Geoportal concatena
// el número de distrito (dos cifras) con el número de barrio dentro del distrito.
const namesByDistrict = [
  ['la Seu', 'la Xerea', 'el Carme', 'el Pilar', 'el Mercat', 'Sant Francesc'],
  ['Russafa', 'el Pla del Remei', 'la Gran Via'],
  ['el Botànic', 'la Roqueta', 'la Petxina', 'Arrancapins'],
  ['Campanar', 'les Tendetes', 'el Calvari', 'Sant Pau'],
  ['Marxalenes', 'Morvedre', 'Trinitat', 'Tormos', 'Sant Antoni'],
  ['Exposició', 'Mestalla', 'Jaume Roig', 'Ciutat Universitària'],
  ['Nou Moles', 'Soternes', 'Tres Forques', 'la Fontsanta', 'la Llum'],
  ['Patraix', 'Sant Isidre', 'Vara de Quart', 'el Safranar', 'Favara'],
  ['la Raiosa', "l'Hort de Senabre", 'la Creu Coberta', 'Sant Marcel·lí', 'Camí Real'],
  ['Mont-Olivet', 'en Corts', 'Malilla', 'la Fonteta de Sant Lluís', 'na Rovella', 'la Punta', 'Ciutat de les Arts i de les Ciències'],
  ['el Grau', 'el Cabanyal-el Canyamelar', 'la Malva-rosa', 'Beteró', 'Natzaret'],
  ['Aiora', 'Albors', 'la Creu del Grau', 'Camí Fondo', 'Penya-roja'],
  ["l'Illa Perduda", 'Ciutat Jardí', "l'Amistat", 'la Bega Baixa', 'la Carrasca'],
  ['Benimaclet', 'Camí de Vera'],
  ['Orriols', 'Torrefiel', 'Sant Llorenç'],
  ['Benicalap', 'Ciutat Fallera'],
  ['Benifaraig', 'Poble Nou', 'Carpesa', 'les Cases de Bàrcena', 'Mauella', 'Massarrojos', 'Borbotó'],
  ['Benimàmet', 'Beniferri'],
  ["el Forn d'Alcedo", "Castellar-l'Oliveral", 'Pinedo', 'el Saler', 'el Palmar', 'el Perellonet', 'la Torre', 'Faitanar'],
];

const namesById = new Map(namesByDistrict.flatMap((neighborhoods, districtIndex) => {
  const districtId = String(districtIndex + 1).padStart(2, '0');
  return neighborhoods.map((name, neighborhoodIndex) => [districtId + (neighborhoodIndex + 1), name]);
}));

async function loadCollection(path) {
  if (path) {
    return JSON.parse(await readFile(path, 'utf8'));
  }

  const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`El Geoportal devolvió HTTP ${response.status}`);
  }
  return response.json();
}

function isPosition(position) {
  return Array.isArray(position) && position.length === 2 && position.every(Number.isFinite)
    && Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90;
}

function isClosedRing(ring) {
  return Array.isArray(ring) && ring.length >= 4 && ring.every(isPosition)
    && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];
}

function toNeighborhoods(collection) {
  if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)
    || collection.exceededTransferLimit || collection.properties?.exceededTransferLimit) {
    throw new Error('La respuesta del Geoportal no contiene una colección GeoJSON completa');
  }

  const polygonsById = new Map();
  for (const feature of collection.features) {
    const id = feature.properties?.coddistbar;
    if (!namesById.has(id)) {
      throw new Error(`Código municipal desconocido: ${id}`);
    }

    const geometry = feature.geometry;
    const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.coordinates;
    if (!['Polygon', 'MultiPolygon'].includes(geometry?.type) || !Array.isArray(polygons)
      || polygons.length === 0 || !polygons.every(polygon => Array.isArray(polygon)
        && polygon.length > 0 && polygon.every(isClosedRing))) {
      throw new Error(`Geometría inválida para el barrio ${id}`);
    }

    const parts = polygonsById.get(id) ?? [];
    parts.push(...polygons);
    polygonsById.set(id, parts);
  }

  const features = Array.from(namesById, ([id, nombre]) => {
    const polygons = polygonsById.get(id);
    if (!polygons) {
      throw new Error(`Falta el barrio ${id} (${nombre}) en la respuesta del Geoportal`);
    }
    if (id === '175' && polygons.length < 2) {
      throw new Error('El barrio 175 debe incluir las áreas de Mauella y de Rafalell i Vistabella');
    }

    return {
      type: 'Feature',
      properties: { id, nombre },
      geometry: polygons.length === 1
        ? { type: 'Polygon', coordinates: polygons[0] }
        : { type: 'MultiPolygon', coordinates: polygons },
    };
  });

  return features;
}

const collection = await loadCollection(process.argv[2]);
const features = toNeighborhoods(collection);
const directory = new URL('../public/data/valencia/', import.meta.url);
const destination = new URL('barrios.geojson', directory);
const temporaryFile = new URL(`barrios-${randomUUID()}.tmp`, directory);
const rows = features.map(feature => `    ${JSON.stringify(feature)}`).join(',\n');

await mkdir(directory, { recursive: true });
try {
  await writeFile(temporaryFile, `{"type":"FeatureCollection","features":[\n${rows}\n]}\n`);
  await rename(temporaryFile, destination);
} finally {
  await rm(temporaryFile, { force: true });
}

console.log(`${features.length} barrios guardados en public/data/valencia/barrios.geojson.`);
