import { getActiveDisplay } from '../config.js';
import { calcEffectiveLineWeight } from '../utils/geo.js';

let cachedEntries = [];
let cachedColorBuckets = [];
let cachedPriorEntries = [];
let hasPriorFilter = false;
let offscreenCanvas = null;
let fogRafId = 0;
let pendingMap = null;
let pendingDisplay = null;

function getCanvas() {
  return document.getElementById('fogCanvas');
}

function getOffscreenCanvas(width, height) {
  if (!offscreenCanvas) {
    offscreenCanvas = document.createElement('canvas');
  }
  if (offscreenCanvas.width !== width || offscreenCanvas.height !== height) {
    offscreenCanvas.width = width;
    offscreenCanvas.height = height;
  }
  return offscreenCanvas;
}

function cancelPendingFogSync() {
  if (fogRafId) {
    cancelAnimationFrame(fogRafId);
    fogRafId = 0;
  }
  pendingMap = null;
  pendingDisplay = null;
}

function parseEpochDay(dayKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey || '');
  if (!m) return null;
  return Math.floor(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)) / 86400000);
}

function buildFogEntries(segments) {
  if (!segments || segments.length === 0) return [];
  const entries = [];

  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const pts = Array.isArray(seg) ? seg : (seg && seg.pts);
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

    const dayKey = Array.isArray(seg) ? '' : (seg.dayKey || '');
    const epochDay = parseEpochDay(dayKey);
    entries.push({ pts, dayKey, epochDay, minLat, maxLat, minLon, maxLon });
  }

  return entries;
}

// group by integer hue (0..270) from calendar day; sorted newest -> oldest so oldest discovery date wins on overlap
function buildColorBuckets(entries) {
  if (!entries || entries.length === 0) return [];

  let minDay = Infinity;
  let maxDay = -Infinity;
  for (let i = 0; i < entries.length; i++) {
    const ed = entries[i].epochDay;
    if (ed !== null) {
      if (ed < minDay) minDay = ed;
      if (ed > maxDay) maxDay = ed;
    }
  }

  const hasDays = minDay <= maxDay;
  const spanDays = hasDays ? Math.max(0, maxDay - minDay) : 0;
  const bucketMap = new Map();

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    let hue = 0;
    if (hasDays && entry.epochDay !== null) {
      const t = spanDays > 0 ? (entry.epochDay - minDay) / spanDays : 1;
      hue = Math.round(270 - t * 270);
    } else if (entries.length > 1) {
      hue = Math.round(270 - (i / (entries.length - 1)) * 270);
    }

    let bucket = bucketMap.get(hue);
    if (!bucket) {
      bucket = {
        hue,
        color: `hsl(${hue}, 95%, 48%)`,
        minLat: entry.minLat,
        maxLat: entry.maxLat,
        minLon: entry.minLon,
        maxLon: entry.maxLon,
        entries: []
      };
      bucketMap.set(hue, bucket);
    } else {
      if (entry.minLat < bucket.minLat) bucket.minLat = entry.minLat;
      if (entry.maxLat > bucket.maxLat) bucket.maxLat = entry.maxLat;
      if (entry.minLon < bucket.minLon) bucket.minLon = entry.minLon;
      if (entry.maxLon > bucket.maxLon) bucket.maxLon = entry.maxLon;
    }
    bucket.entries.push(entry);
  }

  // hue 0 (newest) drawn first, hue 270 (oldest) drawn last so first discovery wins
  return [...bucketMap.values()].sort((a, b) => a.hue - b.hue);
}

function isOutsideView(box, view) {
  return (
    box.maxLat < view.minLat ||
    box.minLat > view.maxLat ||
    box.maxLon < view.minLon ||
    box.minLon > view.maxLon
  );
}

function strokeVisibleEntries(ctx, map, entries, view) {
  if (!entries || entries.length === 0) return false;
  ctx.beginPath();
  let hasVisible = false;

  for (let s = 0; s < entries.length; s++) {
    const entry = entries[s];
    if (isOutsideView(entry, view)) continue;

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
  return hasVisible;
}

function drawFogEntries(map, entries, display, { allowStyle = true } = {}) {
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

  const style = allowStyle ? (d.exploredStyle || 'clear') : 'clear';
  const showHighlightNew = style === 'highlightNew' && hasPriorFilter;
  const hasAnyEntries = (entries && entries.length > 0) || (showHighlightNew && cachedPriorEntries.length > 0);
  if (!hasAnyEntries) return;

  const lineWidth = calcEffectiveLineWeight(d, map);
  const pad = Math.ceil(lineWidth) + 8;
  const nw = map.containerPointToLatLng([-pad, -pad]);
  const se = map.containerPointToLatLng([size.x + pad, size.y + pad]);
  const view = {
    minLat: Math.min(nw.lat, se.lat),
    maxLat: Math.max(nw.lat, se.lat),
    minLon: Math.min(nw.lng, se.lng),
    maxLon: Math.max(nw.lng, se.lng)
  };

  // erase revealed track paths
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = 1.0;

  if (showHighlightNew && cachedPriorEntries.length > 0) {
    strokeVisibleEntries(ctx, map, cachedPriorEntries, view);
  }
  strokeVisibleEntries(ctx, map, entries, view);

  const tintAlpha = (d.tintOpacity !== undefined ? d.tintOpacity : 35) / 100;

  if (style === 'time' && cachedColorBuckets.length > 0) {
    const off = getOffscreenCanvas(canvas.width, canvas.height);
    const offCtx = off.getContext('2d');
    offCtx.clearRect(0, 0, off.width, off.height);
    offCtx.globalCompositeOperation = 'source-over';
    offCtx.lineCap = 'round';
    offCtx.lineJoin = 'round';
    offCtx.lineWidth = lineWidth;
    offCtx.globalAlpha = 1.0;

    let drewAny = false;
    for (let b = 0; b < cachedColorBuckets.length; b++) {
      const bucket = cachedColorBuckets[b];
      if (isOutsideView(bucket, view)) continue;
      offCtx.strokeStyle = bucket.color;
      if (strokeVisibleEntries(offCtx, map, bucket.entries, view)) {
        drewAny = true;
      }
    }

    if (drewAny) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = tintAlpha;
      ctx.drawImage(off, 0, 0);
    }
  } else if (showHighlightNew && entries && entries.length > 0) {
    const off = getOffscreenCanvas(canvas.width, canvas.height);
    const offCtx = off.getContext('2d');
    offCtx.clearRect(0, 0, off.width, off.height);
    offCtx.lineCap = 'round';
    offCtx.lineJoin = 'round';
    offCtx.lineWidth = lineWidth;
    offCtx.globalAlpha = 1.0;

    // draw selected period in highlight color, then erase all earlier history
    offCtx.globalCompositeOperation = 'source-over';
    offCtx.strokeStyle = d.highlightColor || '#ff6b00';
    const drewSelected = strokeVisibleEntries(offCtx, map, entries, view);

    if (drewSelected) {
      if (cachedPriorEntries.length > 0) {
        offCtx.globalCompositeOperation = 'destination-out';
        strokeVisibleEntries(offCtx, map, cachedPriorEntries, view);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = tintAlpha;
      ctx.drawImage(off, 0, 0);
    }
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
  cachedColorBuckets = buildColorBuckets(cachedEntries);
}

export function setFogPriorContext(segments, filterActive) {
  cachedPriorEntries = buildFogEntries(segments);
  hasPriorFilter = Boolean(filterActive);
}

export function renderFogSegments(map, segments, display) {
  cancelPendingFogSync();
  drawFogEntries(map, buildFogEntries(segments), display, { allowStyle: false });
}

export function syncFogCanvas(map, display) {
  cancelPendingFogSync();
  const d = getActiveDisplay(display);
  if (d.renderMode !== 'fog') return;
  drawFogEntries(map, cachedEntries, d, { allowStyle: true });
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
