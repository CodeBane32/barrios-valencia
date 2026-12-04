import { geoJSON, layerGroup, type GeoJSONOptions, type Layer, type Map as LeafletMap } from 'leaflet';
import type { StreetCollection, StreetDetails, StreetProperties } from './types';

const TILE_SIZE = 256;

export function attachStreetDetails(
  map: LeafletMap,
  pane: HTMLElement,
  detail: StreetDetails,
  options: GeoJSONOptions<StreetProperties>,
) {
  const group = layerGroup().addTo(map);
  const displayed = new Map<string, Layer>();
  const pending = new Map<string, AbortController>();

  function visibleTiles(): Set<string> {
    const tiles = new Set<string>();
    if (pane.hidden || map.getZoom() < detail.zoom + 1) return tiles;

    const bounds = map.getBounds();
    const first = map.project(bounds.getNorthWest(), detail.zoom).divideBy(TILE_SIZE).floor();
    const last = map.project(bounds.getSouthEast(), detail.zoom).divideBy(TILE_SIZE).floor();
    for (let x = first.x; x <= last.x; x++) {
      for (let y = first.y; y <= last.y; y++) {
        const key = `${x}-${y}`;
        for (const code of detail.tiles[key] ?? []) {
          if (!detail.provinceCode || code === detail.provinceCode) tiles.add(`${code}/${key}.geojson`);
        }
      }
    }
    return tiles;
  }

  async function loadTile(path: string): Promise<void> {
    const controller = new AbortController();
    pending.set(path, controller);
    try {
      const response = await fetch(detail.baseUrl + path, { signal: controller.signal });
      if (!response.ok) return;
      const data: StreetCollection = await response.json();
      if (controller.signal.aborted) return;
      const layer = geoJSON(data, options).addTo(group);
      displayed.set(path, layer);
    } catch (error) {
      if (!controller.signal.aborted) console.warn(`No se pudo cargar el detalle de calles ${path}.`, error);
    } finally {
      if (pending.get(path) === controller) pending.delete(path);
    }
  }

  function update(): void {
    const visible = visibleTiles();
    for (const [path, controller] of pending) {
      if (visible.has(path)) continue;
      controller.abort();
      pending.delete(path);
    }
    for (const [path, layer] of displayed) {
      if (visible.has(path)) continue;
      group.removeLayer(layer);
      displayed.delete(path);
    }
    for (const path of visible) {
      if (!displayed.has(path) && !pending.has(path)) void loadTile(path);
    }
  }

  map.on('moveend', update);
  return {
    update,
    destroy() {
      map.off('moveend', update);
      for (const controller of pending.values()) controller.abort();
    },
  };
}
