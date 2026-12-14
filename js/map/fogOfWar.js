import { getActiveDisplay } from '../config.js';
import { calcEffectiveLineWeight } from '../utils/geo.js';

let cachedEntries = [];
let fogRafId = 0;
let pendingMap = null;
let pendingDisplay = null;

function getCanvas() {
  return document.getElementById('fogCanvas');
}

function cancelPendingFogSync() {
  if (fogRafId) {
    cancelAnimationFrame(fogRafId);
    fogRafId = 0;
  }
  pendingMap = null;
  pendingDisplay = null;
}

function buildFogEntries(segments) {
  if (!segments || segments.length === 0) return [];
  const entries = [];

  for (let s = 0; s < segments.length; s++) {
    const pts = segments[s];
    if (!pts || pts.length === 0) continue;

    let minLat = pts[0][0];
    let maxLat = minLat;
    let minLon = pts[0][1];
    let maxLon = minLon;

    for (let i = 1; i < pts.length; i++) {
      const lat = pts[i][0];
      const lon = pts[i][1];
      if (lat < minLat) minLat = lat;
      else if (lat > maxLat) maxLat = lat;
      if (lon < minLon) minLon = lon;
      else if (lon > maxLon) maxLon = lon;
    }

    entries.push({ pts, minLat, maxLat, minLon, maxLon });
  }

  return entries;
}

function drawFogEntries(map, entries, display) {
  const canvas = getCanvas();
  if (!canvas || !map) return;

  const d = getActiveDisplay(display);

  const size = map.getSize();
  if (canvas.width !== size.x || canvas.height !== size.y) {
    canvas.width = size.x;
    canvas.height = size.y;
  }

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // fill darkness overlay
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = d.baseColor;
  ctx.globalAlpha = d.lineOpacity / 100;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (!entries || entries.length === 0) return;

  const lineWidth = calcEffectiveLineWeight(d, map);
  const pad = Math.ceil(lineWidth) + 8;
  const nw = map.containerPointToLatLng([-pad, -pad]);
  const se = map.containerPointToLatLng([size.x + pad, size.y + pad]);
  const viewMinLat = Math.min(nw.lat, se.lat);
  const viewMaxLat = Math.max(nw.lat, se.lat);
  const viewMinLon = Math.min(nw.lng, se.lng);
  const viewMaxLon = Math.max(nw.lng, se.lng);

  // erase revealed track paths
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = 1.0;
  ctx.beginPath();

  let hasVisible = false;

  for (let s = 0; s < entries.length; s++) {
    const entry = entries[s];
    if (
      entry.maxLat < viewMinLat ||
      entry.minLat > viewMaxLat ||
      entry.maxLon < viewMinLon ||
      entry.minLon > viewMaxLon
    ) {
      continue;
    }

    hasVisible = true;
    const pts = entry.pts;
    const firstPx = map.latLngToContainerPoint(pts[0]);
    ctx.moveTo(firstPx.x, firstPx.y);
    if (pts.length === 1) {
      ctx.lineTo(firstPx.x + 0.1, firstPx.y);
      continue;
    }

    for (let i = 1; i < pts.length; i++) {
      const px = map.latLngToContainerPoint(pts[i]);
      ctx.lineTo(px.x, px.y);
    }
  }

  if (hasVisible) {
    ctx.stroke();
  }
}

export function setFogVisible(visible) {
  const canvas = getCanvas();
  if (!canvas) return;
  canvas.style.display = visible ? 'block' : 'none';
  if (!visible) {
    cancelPendingFogSync();
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

export function setFogSegments(segments) {
  cachedEntries = buildFogEntries(segments);
}

export function renderFogSegments(map, segments, display) {
  cancelPendingFogSync();
  drawFogEntries(map, buildFogEntries(segments), display);
}

export function syncFogCanvas(map, display) {
  cancelPendingFogSync();
  const d = getActiveDisplay(display);
  if (d.renderMode !== 'fog') return;
  drawFogEntries(map, cachedEntries, d);
}

export function requestFogSync(map, display) {
  const d = getActiveDisplay(display);
  if (d.renderMode !== 'fog') return;
  pendingMap = map;
  pendingDisplay = d;
  if (fogRafId) return;
  fogRafId = requestAnimationFrame(() => {
    fogRafId = 0;
    const m = pendingMap;
    const disp = pendingDisplay;
    pendingMap = null;
    pendingDisplay = null;
    if (m && disp) {
      syncFogCanvas(m, disp);
    }
  });
}
