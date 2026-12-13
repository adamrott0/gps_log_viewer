import { getActiveDisplay } from '../config.js';

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;

export function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) * Math.cos(lat2 * DEG_TO_RAD) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  return haversineKm(lat1, lon1, lat2, lon2) * 1000;
}

export function calcMetersPerPx(lat, zoom) {
  return (40075016.686 * Math.cos(lat * DEG_TO_RAD)) / (256 * Math.pow(2, zoom));
}

export function calcEffectiveLineWeight(display, map) {
  const d = display.modes ? getActiveDisplay(display) : display;
  if (!d.physicalWidth) {
    return d.lineWeight;
  }
  const centerLat = map.getCenter().lat;
  const mpp = calcMetersPerPx(centerLat, map.getZoom());
  const meters = d.physicalWidthMeters || 10;
  return Math.max(1, meters / mpp);
}
