import { mountGame } from './game';
import type { NeighborhoodCollection } from './types';
import './startup.css';

async function start(root: HTMLElement): Promise<void> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/barrios.geojson`);
    if (!response.ok) throw new Error(`GeoJSON: HTTP ${response.status}`);

    const data: NeighborhoodCollection = await response.json();
    if (data.type !== 'FeatureCollection' || !data.features?.length) {
      throw new Error('El GeoJSON no contiene barrios.');
    }

    mountGame(root, data);
  } catch (error) {
    console.error(error);

    const status = document.createElement('p');
    status.className = 'load-status';
    status.setAttribute('role', 'alert');
    status.textContent = 'No se ha podido cargar el mapa. Recarga la página para volver a intentarlo.';
    root.replaceChildren(status);
  }
}

const root = document.querySelector<HTMLElement>('#app');
if (root) void start(root);
