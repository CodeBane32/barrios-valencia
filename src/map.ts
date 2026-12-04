import {
  Control,
  CRS,
  DomEvent,
  PolyUtil,
  Polygon,
  canvas,
  control,
  geoJSON,
  latLng,
  latLngBounds,
  map as createMap,
  point,
  type FitBoundsOptions,
  type GeoJSONOptions,
  type LatLng,
  type LatLngBounds,
  type PathOptions,
  type Point,
  type PolylineOptions,
} from "leaflet";
import "leaflet/dist/leaflet.css";
import "./map.css";
import { attachStreetDetails } from "./street-details";
import type { CityData, StreetProperties } from "./types";

export const QUESTION_OVERVIEW_SCALE = 1.224;

export interface NeighborhoodMap {
  setNeighborhoods(ids: ReadonlySet<string>): void;
  setSelectionEnabled(enabled: boolean): void;
  setHighlights(highlights?: NeighborhoodHighlights): void;
  setFullscreen(enabled: boolean): void;
  resetView(animate?: boolean, scale?: number): void;
  destroy(): void;
}

interface NeighborhoodHighlights {
  correctId?: string;
  incorrectId?: string;
  pendingId?: string;
  correctIds?: ReadonlySet<string>;
  revealedIds?: ReadonlySet<string>;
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

const answerRevealStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#f3f8ff",
  weight: 2,
  fillColor: "#376eb2",
};

const mistakeStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#fff7e6",
  fillColor: "#e1ad59",
};

const incorrectStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#fff8f1",
  weight: 2,
  fillColor: "#c85248",
};

const pendingStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#573b70",
  weight: 2.4,
  fillColor: "#bca9ce",
};

const inactiveStyle: PathOptions = {
  ...neighborhoodStyle,
  color: "#e7eee7",
  fillColor: "#d0ded3",
};

const waterStyle: PolylineOptions = {
  className: "water-outline",
  color: "#66829a",
  weight: 0.65,
  opacity: 1,
  fillColor: "#7893a9",
  fillOpacity: 1,
  lineJoin: "round",
  lineCap: "round",
  smoothFactor: 1.5,
};

export function createNeighborhoodMap(
  container: HTMLElement,
  { city, neighborhoods: data, water, streets, streetDetails, coast }: CityData,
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
  const omittedFromOverview = new Set(city.overview?.omitNeighborhoodIds);
  let activeNeighborhoods: ReadonlySet<string> | undefined;
  const overviewBounds = latLngBounds([]);
  const allCoast = latLngBounds([]);
  const overviewCoast = latLngBounds([]);
  const coastByNeighborhood = new Map(Object.entries(coast?.boundsByNeighborhood ?? {}).map(
    ([id, [west, south, east, north]]) => [id, latLngBounds([south, west], [north, east])],
  ));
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
      const shore = coastByNeighborhood.get(id);
      if (shore) allCoast.extend(shore);
      if (!omittedFromOverview.has(id)) {
        overviewBounds.extend(layer.getBounds());
        if (shore) overviewCoast.extend(shore);
      }
      layer.on("click", () => {
        // Leaflet discards drag clicks. A pinch can still emit a synthetic click.
        if (selectionEnabled && !pinchGesture && (!activeNeighborhoods || activeNeighborhoods.has(id))) {
          onSelect(id);
        }
      });
    },
  }).addTo(map);

  const waterPane = map.createPane("water");
  waterPane.style.zIndex = "405";
  waterPane.style.pointerEvents = "none";
  geoJSON([...water.features, ...(coast?.sea?.features ?? [])], {
    pane: "water",
    interactive: false,
    style: (feature) => feature?.properties.stroke === false
      ? { ...waterStyle, stroke: false, smoothFactor: 0 }
      : waterStyle,
  }).addTo(map);

  const streetPane = map.createPane("streets");
  streetPane.style.zIndex = "407";
  streetPane.style.opacity = "0.8";
  streetPane.style.pointerEvents = "none";
  streetPane.setAttribute("aria-hidden", "true");
  const streetOptions: PolylineOptions & GeoJSONOptions<StreetProperties> = {
    pane: "streets",
    renderer: canvas({ pane: "streets" }),
    interactive: false,
    style: (feature) => ({
      color: "#5c5348",
      weight: feature?.properties.major ? 1.15 : 0.75,
      opacity: feature?.properties.major ? 0.42 : 0.26,
      smoothFactor: 0.65,
    }),
  };
  geoJSON(streets, streetOptions).addTo(map);
  const detailedStreets = streetDetails && attachStreetDetails(map, streetPane, streetDetails, streetOptions);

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
  const overviewFeature = data.features.find(({ properties }) => properties.id === city.overview?.centerNeighborhoodId);
  const overviewCenter = overviewFeature?.geometry.type === "Polygon"
    ? PolyUtil.polygonCenter(overviewFeature.geometry.coordinates[0].map(([lng, lat]) => latLng(lat, lng)), CRS.EPSG3857)
    : undefined;
  let fullscreen = false;
  let overviewScale = 1;
  let zoneBounds: LatLngBounds | undefined;
  let zoneCoast = latLngBounds([]);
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

  function withCoast(bounds: LatLngBounds, marine: LatLngBounds): LatLngBounds {
    return bounds.isValid() && marine.isValid()
      ? latLngBounds(bounds.getSouthWest(), bounds.getNorthEast()).extend(marine)
      : bounds;
  }

  const allFrame = withCoast(allBounds, allCoast);
  const fullscreenFrame = overviewCenter && allFrame !== allBounds
    ? boundsCenteredOn(allFrame, overviewCenter)
    : allFrame;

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
      const paddingTopLeft = point(fullscreen ? sidePadding : padding, padding);
      const paddingBottomRight = point(sidePadding, padding);
      const fullOverview = fullscreen && targetBounds === allBounds;
      const frame = targetBounds === zoneBounds ? withCoast(targetBounds, zoneCoast)
        : targetBounds === allBounds ? allFrame
          : targetBounds === overviewBounds ? withCoast(targetBounds, overviewCoast)
            : targetBounds;
      let allNeighborhoodsZoom = 0;
      let coastalZoomLimit = Infinity;
      if (allBounds.isValid() && (resized || fullOverview)) {
        const horizontalPadding = Math.min(sidePadding, 36);
        const verticalPadding = Math.round(Math.min(width, height) * 0.025);
        const roomyFit = fitZoom(fullscreenFrame, point(sidePadding * 2, padding * 2));
        const tightFit = fitZoom(fullscreenFrame, point(horizontalPadding * 2, verticalPadding * 2));
        allNeighborhoodsZoom = Math.min(tightFit, map.getScaleZoom(1.2, roomyFit));
        if (allFrame !== allBounds) coastalZoomLimit = tightFit;
        if (resized) map.setMinZoom(map.getScaleZoom(0.8, allNeighborhoodsZoom));
      }
      const fullscreenScale = city.overview?.fullscreenScale;
      const isOverview = targetBounds === defaultBounds();
      const overviewZoom = fullOverview && fullscreenScale
        ? Math.min(map.getScaleZoom(fullscreenScale, allNeighborhoodsZoom), coastalZoomLimit)
        : overviewCenter && !zoneBounds && isOverview
          ? map.getBoundsZoom(boundsCenteredOn(frame, overviewCenter), false, point(sidePadding * 2, padding * 2))
          : undefined;
      const scale = isOverview ? overviewScale : 1;
      if (overviewZoom !== undefined || scale !== 1) {
        const baseZoom = overviewZoom ?? map.getBoundsZoom(frame, false, paddingTopLeft.add(paddingBottomRight));
        const paddingOffset = overviewZoom === undefined ? paddingBottomRight.subtract(paddingTopLeft).divideBy(2) : point(0, 0);
        const midpoint = map.project(frame.getNorthWest(), baseZoom).add(map.project(frame.getSouthEast(), baseZoom)).divideBy(2);
        const center = (overviewZoom !== undefined ? overviewCenter : undefined) ?? map.unproject(
          midpoint.add(paddingOffset),
          baseZoom,
        );
        const zoom = Math.min(map.getScaleZoom(scale, baseZoom), map.getMaxZoom());
        if (animated) {
          map.flyTo(center, zoom, { duration: 0.25 });
        } else {
          // Keep the requested scale exact without changing the controls' zoom increments.
          const snap = map.options.zoomSnap;
          if (scale !== 1) map.options.zoomSnap = 0;
          try {
            map.setView(center, zoom, { animate: false });
          } finally {
            map.options.zoomSnap = snap;
          }
        }
        return;
      }
      const options: FitBoundsOptions = {
        paddingTopLeft,
        paddingBottomRight,
      };
      if (animated) {
        map.flyToBounds(frame, { ...options, duration: 0.25 });
      } else {
        map.fitBounds(frame, { ...options, animate: false });
      }
    } else {
      map.setView([0, 0], map.getMinZoom(), { animate: false });
    }
  }

  function resetView(animate = false, scale = 1): void {
    correctionBounds = undefined;
    overviewScale = scale;
    fitView(defaultBounds(), animate);
  }

  function setHighlights({ correctId, incorrectId, pendingId, correctIds, revealedIds }: NeighborhoodHighlights = {}): void {
    for (const [id, path] of paths) {
      const inactive = activeNeighborhoods !== undefined && !activeNeighborhoods.has(id);
      const solved = !inactive && correctIds?.has(id) === true;
      const revealed = !inactive && revealedIds?.has(id) === true;
      let style = inactive ? inactiveStyle : neighborhoodStyle;
      if (id === correctId) {
        style = incorrectId === undefined ? correctStyle : answerRevealStyle;
      } else if (id === incorrectId) {
        style = incorrectStyle;
      } else if (id === pendingId) {
        style = pendingStyle;
      } else if (solved) {
        style = correctStyle;
      } else if (revealed) {
        style = mistakeStyle;
      }
      path.setStyle(style);
      const element = path.getElement();
      element?.classList.toggle("neighborhood-inactive", inactive);
      element?.classList.toggle("neighborhood-revealed", revealed);
      element?.classList.toggle("neighborhood-solved", solved);
      element?.classList.toggle("neighborhood-pending", id === pendingId);
      outlines.get(id)?.setStyle({ color: style.color, weight: style.weight });
    }
    const incorrect = incorrectId === undefined ? undefined : paths.get(incorrectId);
    const correct = correctId === undefined ? undefined : paths.get(correctId);
    incorrect?.bringToFront();
    correct?.bringToFront();
    if (incorrectId !== undefined) outlines.get(incorrectId)?.bringToFront();
    if (correctId !== undefined) outlines.get(correctId)?.bringToFront();
    if (pendingId !== undefined) outlines.get(pendingId)?.bringToFront();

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
    button.className = "leaflet-control map-button map-reset";
    button.title = "Restablecer encuadre";
    button.setAttribute("aria-label", button.title);
    button.addEventListener("click", () => resetView(false, QUESTION_OVERVIEW_SCALE));
    DomEvent.disableClickPropagation(button);
    return button;
  };
  resetControl.addTo(map);

  const streetsControl = new Control({ position: "topright" });
  streetsControl.onAdd = () => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "leaflet-control map-button map-streets";
    button.textContent = "Calles";
    button.title = "Ocultar calles";
    button.setAttribute("aria-pressed", "true");
    button.addEventListener("click", () => {
      const showStreets = streetPane.hidden;
      streetPane.hidden = !showStreets;
      button.title = showStreets ? "Ocultar calles" : "Mostrar calles";
      button.setAttribute("aria-pressed", String(showStreets));
      detailedStreets?.update();
    });
    DomEvent.disableClickPropagation(button);
    return button;
  };
  streetsControl.addTo(map);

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
      zoneCoast = latLngBounds([]);
      for (const id of activeNeighborhoods ?? []) {
        const path = paths.get(id);
        if (path) bounds.extend(path.getBounds());
        const shore = coastByNeighborhood.get(id);
        if (shore) zoneCoast.extend(shore);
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
      resetView(false, overviewScale);
    },
    setHighlights,
    resetView,
    destroy() {
      resizeObserver.disconnect();
      detailedStreets?.destroy();
      container.removeEventListener("pointerdown", trackPointerDown, true);
      window.removeEventListener("pointerup", trackPointerEnd, true);
      window.removeEventListener("pointercancel", trackPointerEnd, true);
      map.remove();
      container.classList.remove("neighborhood-map", "neighborhood-map--selecting");
    },
  };
}
