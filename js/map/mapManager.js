import { BASE_MAPS } from '../config.js';

let mapInstance = null;
let currentTileLayer = null;
let pickerClickHandler = null;
let pickerKeyHandler = null;
let pickerCancelCallback = null;

export function initMap(containerId, initialBaseMap = 'osm') {
  mapInstance = L.map(containerId, { preferCanvas: true }).setView([49.8, 15.5], 7);
  setBaseMap(initialBaseMap);
  return mapInstance;
}

export function getMap() {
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
