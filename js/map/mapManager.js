import { BASE_MAPS } from '../config.js';
import { escapeHtml } from '../utils/format.js';

let mapInstance = null;
let currentTileLayer = null;
let mapyLogoControl = null;
let poiCircleLayers = [];
let pickerClickHandler = null;
let pickerKeyHandler = null;
let pickerCancelCallback = null;

function setMapyLogoVisible(visible) {
  if (!mapInstance) return;
  if (visible && !mapyLogoControl) {
    const LogoControl = L.Control.extend({
      options: { position: 'bottomleft' },
      onAdd() {
        const container = L.DomUtil.create('div', 'mapy-logo-control');
        const link = L.DomUtil.create('a', '', container);
        link.href = 'https://mapy.com/';
        link.target = '_blank';
        link.rel = 'noopener';
        link.innerHTML = '<img src="https://api.mapy.com/img/api/logo.svg" width="100" alt="Mapy.com">';
        L.DomEvent.disableClickPropagation(link);
        return container;
      }
    });
    mapyLogoControl = new LogoControl().addTo(mapInstance);
  } else if (!visible && mapyLogoControl) {
    mapInstance.removeControl(mapyLogoControl);
    mapyLogoControl = null;
  }
}

export function initMap(containerId, initialBaseMap = 'osm') {
  mapInstance = L.map(containerId, { preferCanvas: true }).setView([49.8, 15.5], 7);
  setBaseMap(initialBaseMap);
  return mapInstance;
}

export function setBaseMap(mapKey) {
  if (!mapInstance) return;
  const cfg = BASE_MAPS[mapKey] || BASE_MAPS.osm;
  if (currentTileLayer) {
    mapInstance.removeLayer(currentTileLayer);
  }
  currentTileLayer = L.tileLayer(cfg.url, {
    maxZoom: cfg.maxZoom,
    attribution: cfg.attribution
  }).addTo(mapInstance);
  setMapyLogoVisible(cfg.provider === 'mapy');
}

export function fitMapToPoints(points) {
  if (!mapInstance || points.length === 0) return;
  const bounds = L.latLngBounds();
  for (let i = 0; i < points.length; i++) {
    bounds.extend([points[i].lat, points[i].lon]);
  }
  if (bounds.isValid()) {
    mapInstance.fitBounds(bounds);
  }
}

export function fitMapToDayBounds(daySummary) {
  if (!mapInstance || !daySummary) return;
  const bounds = L.latLngBounds(
    [daySummary.minLat, daySummary.minLon],
    [daySummary.maxLat, daySummary.maxLon]
  );
  if (bounds.isValid()) {
    mapInstance.fitBounds(bounds);
  }
}

export function renderPoiCircles(pois, visible) {
  if (!mapInstance) return;
  for (let i = 0; i < poiCircleLayers.length; i++) {
    mapInstance.removeLayer(poiCircleLayers[i]);
  }
  poiCircleLayers = [];

  if (!visible || !Array.isArray(pois)) return;

  for (let i = 0; i < pois.length; i++) {
    const poi = pois[i];
    const circle = L.circle([poi.lat, poi.lon], {
      radius: poi.radius,
      color: '#2563eb',
      weight: 2,
      opacity: 0.85,
      fillColor: '#3b82f6',
      fillOpacity: 0.15
    }).addTo(mapInstance);
    circle.bindPopup(`<div><b>${escapeHtml(poi.name)}</b><br>Radius: ${poi.radius} m</div>`);
    poiCircleLayers.push(circle);
  }
}

export function focusMapOnPoi(poi) {
  if (!mapInstance || !poi) return;
  const bounds = L.latLng(poi.lat, poi.lon).toBounds(Math.max(poi.radius * 4, 200));
  mapInstance.fitBounds(bounds, { maxZoom: 17 });
}

export function startPoiPicker(onPick, onCancel) {
  if (!mapInstance) return;
  stopPoiPicker(false);

  const mapEl = document.getElementById('map');
  const banner = document.getElementById('mapPickerBanner');
  mapEl.classList.add('picking-poi');
  banner.classList.remove('hidden');

  pickerCancelCallback = onCancel;

  pickerClickHandler = e => {
    const lat = Number(e.latlng.lat.toFixed(6));
    const lon = Number(e.latlng.lng.toFixed(6));
    stopPoiPicker(false);
    if (onPick) onPick(lat, lon);
  };

  pickerKeyHandler = e => {
    if (e.key === 'Escape') {
      stopPoiPicker(true);
    }
  };

  mapInstance.on('click', pickerClickHandler);
  window.addEventListener('keydown', pickerKeyHandler);
}

export function stopPoiPicker(triggerCancel = false) {
  const mapEl = document.getElementById('map');
  const banner = document.getElementById('mapPickerBanner');
  if (mapEl) mapEl.classList.remove('picking-poi');
  if (banner) banner.classList.add('hidden');

  if (mapInstance && pickerClickHandler) {
    mapInstance.off('click', pickerClickHandler);
  }
  if (pickerKeyHandler) {
    window.removeEventListener('keydown', pickerKeyHandler);
  }

  const cb = pickerCancelCallback;
  pickerClickHandler = null;
  pickerKeyHandler = null;
  pickerCancelCallback = null;

  if (triggerCancel && cb) cb();
}
