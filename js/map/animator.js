import { getActiveDisplay } from '../config.js';
import { calcEffectiveLineWeight } from '../utils/geo.js';
import { getTimeGradientColor } from '../utils/colors.js';
import { renderFogSegments } from './fogOfWar.js';

const FPS = 20;

let animTimer = null;
let animLayers = [];
let animPoints = [];
let animIndex = 0;
let pointsPerFrame = 0;
let activePolyline = null;
let activeColor = '';
let onFinishCallback = null;

function clearAnimLayers(map) {
  for (let i = 0; i < animLayers.length; i++) {
    map.removeLayer(animLayers[i]);
  }
  animLayers = [];
  activePolyline = null;
  activeColor = '';
}

function findSnakeTailIndex(points, headIdx, snakeHours) {
  const headTs = points[headIdx].ts;
  const cutoff = headTs - snakeHours * 3600000;
  let tail = headIdx;
  while (tail > 0 && points[tail].ts >= cutoff) {
    tail--;
  }
  return tail;
}

function buildFogAnimSegments(points, startIdx, endIdx) {
  const segments = [];
  let current = [];

  for (let i = startIdx; i < endIdx; i++) {
    const pt = points[i];
    if (pt.isDropout && current.length > 0) {
      segments.push(current);
      current = [];
    }
    current.push([pt.lat, pt.lon]);
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

function drawRainbowRange(map, points, startIdx, endIdx, totalLen, weight, dropoutMode, resetLayers) {
  if (resetLayers) {
    clearAnimLayers(map);
  }

  for (let i = startIdx; i < endIdx; i++) {
    const pt = points[i];
    const latlng = [pt.lat, pt.lon];
    const prev = i > 0 ? points[i - 1] : null;
    const isBreak = pt.isDropout && (dropoutMode === 'split' || dropoutMode === 'dash');

    if (isBreak) {
      if (prev && dropoutMode === 'dash') {
        const dashPoly = L.polyline([[prev.lat, prev.lon], latlng], {
          color: '#666666',
          weight: Math.max(2, Math.min(weight, 6)),
          opacity: 0.45,
          dashArray: '6, 8',
          interactive: false
        }).addTo(map);
        animLayers.push(dashPoly);
      }
      activePolyline = null;
      activeColor = '';
    }

    const color = getTimeGradientColor(i, totalLen);
    if (color !== activeColor || !activePolyline) {
      activeColor = color;
      const pts = [latlng];
      if (prev && !isBreak && (i > startIdx || !resetLayers)) {
        pts.unshift([prev.lat, prev.lon]);
      }
      activePolyline = L.polyline(pts, {
        color,
        weight,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);
      animLayers.push(activePolyline);
    } else {
      activePolyline.addLatLng(latlng);
    }
  }
}

export function startAnimation(map, state, options, onBeforeStart, onFinish) {
  if (state.filteredPoints.length === 0) return false;

  animPoints = state.filteredPoints;
  onFinishCallback = onFinish;
  state.isAnimating = true;

  if (onBeforeStart) onBeforeStart();
  clearAnimLayers(map);

  const durationSec = Math.max(1, options.durationSec || 10);
  pointsPerFrame = animPoints.length / (durationSec * FPS);
  animIndex = 0;

  const d = getActiveDisplay(state.display);
  if (d.renderMode === 'fog') {
    renderFogSegments(map, [], d);
  }

  animTimer = setInterval(() => stepAnimation(map, state, options), 1000 / FPS);
  return true;
}

function stepAnimation(map, state, options) {
  const prevIdx = Math.floor(animIndex);
  const nextIdx = Math.min(animPoints.length, Math.floor(animIndex + pointsPerFrame));

  if (prevIdx === nextIdx) {
    animIndex += pointsPerFrame;
    return;
  }

  const headPt = animPoints[nextIdx - 1];
  const d = getActiveDisplay(state.display);
  const isFog = d.renderMode === 'fog';
  const weight = calcEffectiveLineWeight(d, map);

  // pan before rendering fog so canvas aligns with map tiles
  if (options.followCamera && headPt) {
    map.panTo([headPt.lat, headPt.lon], { animate: false });
  }

  if (isFog) {
    const startIdx = options.fadingSnake
      ? findSnakeTailIndex(animPoints, nextIdx - 1, options.snakeHours)
      : 0;
    const segments = buildFogAnimSegments(animPoints, startIdx, nextIdx);
    renderFogSegments(map, segments, d);
  } else if (options.fadingSnake) {
    const tailIdx = findSnakeTailIndex(animPoints, nextIdx - 1, options.snakeHours);
    drawRainbowRange(
      map,
      animPoints,
      tailIdx,
      nextIdx,
      animPoints.length,
      weight,
      d.dropoutMode,
      true
    );
  } else {
    drawRainbowRange(
      map,
      animPoints,
      prevIdx,
      nextIdx,
      animPoints.length,
      weight,
      d.dropoutMode,
      false
    );
  }

  animIndex += pointsPerFrame;

  if (animIndex >= animPoints.length) {
    stopAnimation(map, state, true);
  }
}

export function stopAnimation(map, state, invokeFinish = true) {
  if (animTimer) {
    clearInterval(animTimer);
    animTimer = null;
  }
  const wasAnimating = state.isAnimating;
  state.isAnimating = false;
  clearAnimLayers(map);

  if (wasAnimating && invokeFinish && onFinishCallback) {
    const cb = onFinishCallback;
    onFinishCallback = null;
    cb();
  }
}

export function updateAnimPhysicalWeights(map, display) {
  const d = display.modes ? getActiveDisplay(display) : display;
  if (!d.physicalWidth || d.renderMode === 'fog') return;
  const newWeight = calcEffectiveLineWeight(d, map);
  for (let i = 0; i < animLayers.length; i++) {
    const layer = animLayers[i];
    if (layer.setStyle && !layer.options.dashArray) {
      layer.setStyle({ weight: newWeight });
    }
  }
}
