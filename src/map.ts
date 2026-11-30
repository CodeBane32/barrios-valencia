import {
  Control,
  CRS,
  DomEvent,
  PolyUtil,
  Polygon,
  control,
  geoJSON,
  latLng,
  latLngBounds,
  map as createMap,
  point,
  type FitBoundsOptions,
  type LatLng,
  type LatLngBounds,
  type PathOptions,
  type Point,
  type PolylineOptions,
} from "leaflet";
import type { FeatureCollection, MultiPolygon as GeoJsonMultiPolygon, Polygon as GeoJsonPolygon } from "geojson";
import "leaflet/dist/leaflet.css";
import "./map.css";
import turiaGeoJson from "./data/turia.geojson?raw";
import type { NeighborhoodCollection } from "./types";

export interface NeighborhoodMap {
  setNeighborhoods(ids: ReadonlySet<string>): void;
  setSelectionEnabled(enabled: boolean): void;
  setHighlights(highlights?: NeighborhoodHighlights): void;
  setFullscreen(enabled: boolean): void;
  resetView(animate?: boolean): void;
  destroy(): void;
}

interface NeighborhoodHighlights {
  correctId?: string;
  incorrectId?: string;
  correctIds?: ReadonlySet<string>;
  mistakeIds?: ReadonlySet<string>;
}

const neighborhoodStyle: PathOptions = {
  className: "neighborhood-polygon",
  stroke: false,
  color: "#fbfaf4",
  weight: 1.35,
  fillColor: "#98b4a0",
  fillOpacity: 1,
};

const correctStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#f9fbf6",
  weight: 2,
  fillColor: "#32735a",
};

const mistakeStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#fff7e6",
  fillColor: "#e1ad59",
};

const incorrectStyle: PathOptions = {
  ...mistakeStyle,
  weight: 2,
};

const inactiveStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#e7eee7",
  fillColor: "#d0ded3",
};

const turiaStyle: PolylineOptions = {
  className: "turia-outline",
  color: "#829f90",
  weight: 0.65,
  opacity: 1,
  fillColor: "#8ca999",
  fillOpacity: 1,
  lineJoin: "round",
  lineCap: "round",
  smoothFactor: 1.5,
};

// Pinedo, el Saler, el Palmar y el Perellonet se alcanzan navegando hacia el sur.
const southernNeighborhoods = new Set(["193", "194", "195", "196"]);
const turia = JSON.parse(turiaGeoJson) as FeatureCollection<
  GeoJsonPolygon | GeoJsonMultiPolygon,
  { cauce: "antiguo" | "nuevo" }
>;

export function createNeighborhoodMap(
  container: HTMLElement,
  data: NeighborhoodCollection,
  onSelect: (id: string) => void,
): NeighborhoodMap {
  container.classList.add("neighborhood-map", "neighborhood-map--selecting");

  const map = createMap(container, {
    attributionControl: false,
    zoomControl: false,
    zoomAnimation: false,
    doubleClickZoom: false,
    trackResize: false,
    minZoom: 4,
    maxZoom: 19,
    bounceAtZoomLimits: false,
    zoomSnap: 0.1,
    zoomDelta: 0.8,
  });

  let selectionEnabled = true;
  let pinchGesture = false;
  const activeTouches = new Set<number>();
  const paths = new Map<string, Polygon>();
  const outlines = new Map<string, Polygon>();
  let activeNeighborhoods: ReadonlySet<string> | undefined;
  const overviewBounds = latLngBounds([]);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function trackPointerDown(event: PointerEvent): void {
    if (event.pointerType !== "touch") {
      pinchGesture = false;
      return;
    }

    if (activeTouches.size === 0) {
      pinchGesture = !event.isPrimary;
    }
    activeTouches.add(event.pointerId);
    if (activeTouches.size > 1) {
      pinchGesture = true;
    }
  }

  function trackPointerEnd(event: PointerEvent): void {
    activeTouches.delete(event.pointerId);
  }

  container.addEventListener("pointerdown", trackPointerDown, true);
  window.addEventListener("pointerup", trackPointerEnd, true);
  window.addEventListener("pointercancel", trackPointerEnd, true);

  const neighborhoods = geoJSON(data, {
    style: neighborhoodStyle,
    onEachFeature(feature, layer) {
      if (!(layer instanceof Polygon)) {
        return;
      }

      const id = feature.properties.id;
      paths.set(id, layer);
      if (!southernNeighborhoods.has(id)) {
        overviewBounds.extend(layer.getBounds());
      }
      layer.on("click", () => {
        // Leaflet discards drag clicks. A pinch can still emit a synthetic click.
        if (selectionEnabled && !pinchGesture && (!activeNeighborhoods || activeNeighborhoods.has(id))) {
          onSelect(id);
        }
      });
    },
  }).addTo(map);

  const riverPane = map.createPane("turia");
  riverPane.style.zIndex = "405";
  riverPane.style.pointerEvents = "none";
  geoJSON(turia, {
    pane: "turia",
    interactive: false,
    style: (feature) => feature?.properties.cauce === "nuevo"
      ? { ...turiaStyle, stroke: false, smoothFactor: 0 }
      : turiaStyle,
  }).addTo(map);

  const outlinePane = map.createPane("neighborhood-outlines");
  outlinePane.style.zIndex = "410";
  outlinePane.style.pointerEvents = "none";
  geoJSON(data, {
    pane: "neighborhood-outlines",
    interactive: false,
    style: {
      className: "neighborhood-outline",
      color: neighborhoodStyle.color,
      weight: neighborhoodStyle.weight,
      fill: false,
    },
    onEachFeature(feature, layer) {
      if (layer instanceof Polygon) outlines.set(feature.properties.id, layer);
    },
  }).addTo(map);

  const allBounds = neighborhoods.getBounds();
  const xerea = data.features.find(({ properties }) => properties.id === "012");
  const overviewCenter = xerea?.geometry.type === "Polygon"
    ? PolyUtil.polygonCenter(xerea.geometry.coordinates[0].map(([lng, lat]) => latLng(lat, lng)), CRS.EPSG3857)
    : undefined;
  let fullscreen = false;
  let zoneBounds: LatLngBounds | undefined;
  let correctionBounds: LatLngBounds | undefined;
  let width = 0;
  let height = 0;

  function defaultBounds(): LatLngBounds {
    return zoneBounds ?? (fullscreen || !overviewBounds.isValid() ? allBounds : overviewBounds);
  }

  function fitZoom(targetBounds: LatLngBounds, padding: Point): number {
    const extent = map.project(targetBounds.getSouthEast(), 0).subtract(map.project(targetBounds.getNorthWest(), 0));
    const available = map.getSize().subtract(padding);
    return map.getScaleZoom(Math.min(available.x / extent.x, available.y / extent.y), 0);
  }

  function boundsCenteredOn(targetBounds: LatLngBounds, center: LatLng): LatLngBounds {
    const anchor = map.project(center, 0);
    const northWest = map.project(targetBounds.getNorthWest(), 0);
    const southEast = map.project(targetBounds.getSouthEast(), 0);
    const halfExtent = point(
      Math.max(anchor.x - northWest.x, southEast.x - anchor.x),
      Math.max(anchor.y - northWest.y, southEast.y - anchor.y),
    );
    return latLngBounds(map.unproject(anchor.subtract(halfExtent), 0), map.unproject(anchor.add(halfExtent), 0));
  }

  function fitView(targetBounds: LatLngBounds, animate = false): void {
    const resized = width !== container.clientWidth || height !== container.clientHeight;
    width = container.clientWidth;
    height = container.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }

    map.invalidateSize({ animate: false, pan: false });
    const animated = animate && !reducedMotion.matches;
    if (targetBounds.isValid()) {
      const padding = Math.round(Math.min(width, height) * 0.06);
      const sidePadding = Math.max(Math.min(64, Math.round(width / 4)), padding);
      const fullOverview = fullscreen && targetBounds === allBounds;
      let allNeighborhoodsZoom = 0;
      if (allBounds.isValid() && (resized || fullOverview)) {
        const horizontalPadding = Math.min(sidePadding, 36);
        const verticalPadding = Math.round(Math.min(width, height) * 0.025);
        const roomyFit = fitZoom(allBounds, point(sidePadding * 2, padding * 2));
        const tightFit = fitZoom(allBounds, point(horizontalPadding * 2, verticalPadding * 2));
        allNeighborhoodsZoom = Math.min(tightFit, map.getScaleZoom(1.2, roomyFit));
        if (resized) map.setMinZoom(map.getScaleZoom(0.8, allNeighborhoodsZoom));
      }
      const overviewZoom = fullOverview
        ? map.getScaleZoom(1.2, allNeighborhoodsZoom)
        : overviewCenter && !zoneBounds && targetBounds === defaultBounds()
          ? map.getBoundsZoom(boundsCenteredOn(targetBounds, overviewCenter), false, point(sidePadding * 2, padding * 2))
          : undefined;
      if (overviewZoom !== undefined) {
        const zoom = overviewZoom;
        const center = overviewCenter ?? map.unproject(
          map.project(targetBounds.getNorthWest(), zoom).add(map.project(targetBounds.getSouthEast(), zoom)).divideBy(2),
          zoom,
        );
        if (animated) map.flyTo(center, zoom, { duration: 0.25 });
        else map.setView(center, zoom, { animate: false });
        return;
      }
      const options: FitBoundsOptions = {
        paddingTopLeft: [fullscreen ? sidePadding : padding, padding],
        paddingBottomRight: [sidePadding, padding],
      };
      if (animated) {
        map.flyToBounds(targetBounds, { ...options, duration: 0.25 });
      } else {
        map.fitBounds(targetBounds, { ...options, animate: false });
      }
    } else {
      map.setView([39.47, -0.38], 12, { animate: false });
    }
  }

  function resetView(animate = false): void {
    correctionBounds = undefined;
    fitView(defaultBounds(), animate);
  }

  function setHighlights({ correctId, incorrectId, correctIds, mistakeIds }: NeighborhoodHighlights = {}): void {
    for (const [id, path] of paths) {
      const inactive = activeNeighborhoods !== undefined && !activeNeighborhoods.has(id);
      const solved = !inactive && correctIds?.has(id) === true;
      const mistaken = !inactive && (id === incorrectId || mistakeIds?.has(id) === true);
      let style = inactive ? inactiveStyle : neighborhoodStyle;
      if (id === correctId) {
        style = correctStyle;
      } else if (id === incorrectId) {
        style = incorrectStyle;
      } else if (solved) {
        style = correctStyle;
      } else if (mistaken) {
        style = mistakeStyle;
      }
      path.setStyle(style);
      const element = path.getElement();
      element?.classList.toggle("neighborhood-inactive", inactive);
      element?.classList.toggle("neighborhood-mistake", mistaken);
      element?.classList.toggle("neighborhood-solved", solved);
      outlines.get(id)?.setStyle({ color: style.color, weight: style.weight });
    }
    const incorrect = incorrectId === undefined ? undefined : paths.get(incorrectId);
    const correct = correctId === undefined ? undefined : paths.get(correctId);
    incorrect?.bringToFront();
    correct?.bringToFront();
    if (incorrectId !== undefined) outlines.get(incorrectId)?.bringToFront();
    if (correctId !== undefined) outlines.get(correctId)?.bringToFront();

    correctionBounds = undefined;
    if (correct && incorrect) {
      correctionBounds = latLngBounds([]).extend(correct.getBounds()).extend(incorrect.getBounds());
      fitView(correctionBounds, true);
    }
  }

  control.zoom({
    position: "topright",
    zoomInTitle: "Acercar",
    zoomOutTitle: "Alejar",
  }).addTo(map);

  const resetControl = new Control({ position: "topright" });
  resetControl.onAdd = () => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "leaflet-control map-reset";
    button.title = "Restablecer encuadre";
    button.setAttribute("aria-label", button.title);
    button.addEventListener("click", () => resetView());
    DomEvent.disableClickPropagation(button);
    return button;
  };
  resetControl.addTo(map);

  resetView();
  const resizeObserver = new ResizeObserver(() => {
    if (container.clientWidth !== width || container.clientHeight !== height) {
      fitView(correctionBounds ?? defaultBounds());
    }
  });
  resizeObserver.observe(container);

  return {
    setNeighborhoods(ids) {
      activeNeighborhoods = ids.size === paths.size ? undefined : ids;
      const bounds = latLngBounds([]);
      for (const id of activeNeighborhoods ?? []) {
        const path = paths.get(id);
        if (path) bounds.extend(path.getBounds());
      }
      zoneBounds = bounds.isValid() ? bounds : undefined;
      setHighlights();
      resetView(true);
    },
    setSelectionEnabled(enabled) {
      selectionEnabled = enabled;
      container.classList.toggle("neighborhood-map--selecting", enabled);
    },
    setFullscreen(enabled) {
      fullscreen = enabled;
      map.options.zoomSnap = enabled ? 0 : 0.1;
      resetView();
    },
    setHighlights,
    resetView,
    destroy() {
      resizeObserver.disconnect();
      container.removeEventListener("pointerdown", trackPointerDown, true);
      window.removeEventListener("pointerup", trackPointerEnd, true);
      window.removeEventListener("pointercancel", trackPointerEnd, true);
      map.remove();
      container.classList.remove("neighborhood-map", "neighborhood-map--selecting");
    },
  };
}
