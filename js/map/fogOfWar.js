import { getActiveDisplay } from '../config.js';
import { calcEffectiveLineWeight } from '../utils/geo.js';

let cachedSegments = [];

function getCanvas() {
  return document.getElementById('fogCanvas');
}

export function setFogVisible(visible) {
  const canvas = getCanvas();
  if (!canvas) return;
  canvas.style.display = visible ? 'block' : 'none';
  if (!visible) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

export function setFogSegments(segments) {
  cachedSegments = segments || [];
}

export function renderFogSegments(map, segments, display) {
  const canvas = getCanvas();
  if (!canvas || !map) return;

  const d = display.modes ? getActiveDisplay(display) : display;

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

  if (!segments || segments.length === 0) return;

  // erase revealed track paths
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = calcEffectiveLineWeight(d, map);
  ctx.globalAlpha = 1.0;
  ctx.beginPath();

  for (let s = 0; s < segments.length; s++) {
    const pts = segments[s];
    if (pts.length === 0) continue;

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

  ctx.stroke();
}

export function syncFogCanvas(map, display) {
  const d = display.modes ? getActiveDisplay(display) : display;
  if (d.renderMode !== 'fog') return;
  renderFogSegments(map, cachedSegments, d);
}
