import { RENDER_LIMITS, getActiveDisplay } from '../config.js';
import { haversineKm, calcEffectiveLineWeight } from '../utils/geo.js';
import { getTimeGradientColor, getSpeedColor } from '../utils/colors.js';
import { formatDayKey } from '../utils/format.js';

let routeLayers = [];

export function clearRouteLayers(map) {
  for (let i = 0; i < routeLayers.length; i++) {
    map.removeLayer(routeLayers[i]);
  }
  routeLayers = [];
}

export function buildFogDaySegments(points) {
  const segments = [];
  let currentDay = '';
  let currentPts = [];
  let prevPt = null;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const latlng = [pt.lat, pt.lon];

    if (pt.isDropout) {
      if (currentPts.length > 0) {
        segments.push({ dayKey: currentDay, pts: currentPts });
      }
      currentDay = pt.dayKey || '';
      currentPts = [latlng];
    } else if ((pt.dayKey || '') !== currentDay) {
      if (currentPts.length > 0) {
        segments.push({ dayKey: currentDay, pts: currentPts });
      }
      currentDay = pt.dayKey || '';
      currentPts = prevPt ? [[prevPt.lat, prevPt.lon], latlng] : [latlng];
    } else {
      currentPts.push(latlng);
    }

    prevPt = pt;
  }

  if (currentPts.length > 0) {
    segments.push({ dayKey: currentDay, pts: currentPts });
  }
  return segments;
}

export function analyzePointsForRender(points, dropoutMode) {
  const dailySegments = [];
  const dropoutConnectors = [];

  let currentDay = '';
  let currentPts = [];
  let currentTimes = [];
  let prevPt = null;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const latlng = [pt.lat, pt.lon];

    // track/heatmap segment splitting
    const splitsOnDropout = pt.isDropout && (dropoutMode === 'split' || dropoutMode === 'dash');
    if (splitsOnDropout) {
      if (prevPt && dropoutMode === 'dash') {
        dropoutConnectors.push({
          from: [prevPt.lat, prevPt.lon],
          to: latlng
        });
      }
      if (currentPts.length > 0) {
        dailySegments.push({ dayKey: currentDay, points: currentPts, times: currentTimes });
      }
      currentDay = pt.dayKey;
      currentPts = [latlng];
      currentTimes = [pt.ts];
    } else if (pt.dayKey !== currentDay) {
      if (currentPts.length > 0) {
        dailySegments.push({ dayKey: currentDay, points: currentPts, times: currentTimes });
      }
      currentDay = pt.dayKey;
      currentPts = [];
      currentTimes = [];
      if (prevPt) {
        currentPts.push([prevPt.lat, prevPt.lon]);
        currentTimes.push(prevPt.ts);
      }
      currentPts.push(latlng);
      currentTimes.push(pt.ts);
    } else {
      currentPts.push(latlng);
      currentTimes.push(pt.ts);
    }

    prevPt = pt;
  }

  if (currentPts.length > 0) {
    dailySegments.push({ dayKey: currentDay, points: currentPts, times: currentTimes });
  }

  const fogSegments = buildFogDaySegments(points);
  return { dailySegments, fogSegments, dropoutConnectors };
}

function buildDayPopupHtml(dayKey, dailySummary) {
  const st = dailySummary[dayKey];
  const label = formatDayKey(dayKey);
  if (!st) return `<b>Date:</b> ${label}`;
  const avg = st.durationMs > 0 ? (st.distance / (st.durationMs / 3600000)).toFixed(1) : '0.0';
  const newArea = (st.newAreaKm2 || 0).toFixed(2);
  return (
    `<div>` +
    `<b>Date:</b> ${label}<br>` +
    `<b>Distance:</b> ${st.distance.toFixed(2)} km<br>` +
    `<b>New area:</b> ${newArea} km²<br>` +
    `<b>Points:</b> ${st.points}<br>` +
    `<b>Avg speed:</b> ${avg} km/h` +
    `</div>`
  );
}

function drawGradientPolylines(map, segments, display, dailySummary, lineWeight, opacity, bindPopups) {
  const totalSteps = segments.reduce((sum, seg) => sum + Math.max(0, seg.points.length - 1), 0);
  const maxChunks = RENDER_LIMITS.maxGradientChunks;
  const chunkSize = totalSteps > maxChunks ? Math.ceil(totalSteps / maxChunks) : 1;

  let totalChunks = 0;
  for (let s = 0; s < segments.length; s++) {
    const len = segments[s].points.length;
    if (len > 1) totalChunks += Math.ceil((len - 1) / chunkSize);
  }

  let chunkIdx = 0;
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    if (seg.points.length <= 1) continue;
    const popupHtml = bindPopups ? buildDayPopupHtml(seg.dayKey, dailySummary) : null;

    for (let i = 0; i < seg.points.length - 1; i += chunkSize) {
      const endIdx = Math.min(i + chunkSize, seg.points.length - 1);
      const chunkPts = seg.points.slice(i, endIdx + 1);
      let color;

      if (display.colorMode === 'time') {
        color = getTimeGradientColor(chunkIdx, totalChunks);
      } else {
        let distKm = 0;
        for (let j = 0; j < chunkPts.length - 1; j++) {
          distKm += haversineKm(chunkPts[j][0], chunkPts[j][1], chunkPts[j + 1][0], chunkPts[j + 1][1]);
        }
        const dtHr = (seg.times[endIdx] - seg.times[i]) / 3600000;
        const speed = dtHr > 0 ? distKm / dtHr : 0;
        color = getSpeedColor(speed);
      }

      const poly = L.polyline(chunkPts, {
        color,
        weight: lineWeight,
        opacity,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);
      if (popupHtml) poly.bindPopup(popupHtml);
      routeLayers.push(poly);
      chunkIdx++;
    }
  }
}

function drawSolidPolylines(map, segments, display, dailySummary, lineWeight, opacity, bindPopups) {
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    if (seg.points.length <= 1) continue;

    const poly = L.polyline(seg.points, {
      color: display.baseColor,
      weight: lineWeight,
      opacity,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);

    if (bindPopups) {
      poly.bindPopup(buildDayPopupHtml(seg.dayKey, dailySummary));
    }
    routeLayers.push(poly);
  }
}

function drawDropoutConnectors(map, connectors, display, lineWeight, opacity) {
  if (display.dropoutMode !== 'dash' || connectors.length === 0) return;

  const dashColor = '#666666';
  const dashOpacity = Math.max(0.2, Math.min(opacity * 0.5, 0.5));
  const dashWeight = Math.max(2, Math.min(lineWeight, 6));

  for (let i = 0; i < connectors.length; i++) {
    const c = connectors[i];
    const poly = L.polyline([c.from, c.to], {
      color: dashColor,
      weight: dashWeight,
      opacity: dashOpacity,
      dashArray: '6, 8',
      interactive: false
    }).addTo(map);
    routeLayers.push(poly);
  }
}

export function renderMapLayers(map, analysis, display, dailySummary) {
  clearRouteLayers(map);

  const d = getActiveDisplay(display);
  const isFog = d.renderMode === 'fog';
  if (isFog) return;

  const isHeatmap = d.renderMode === 'heatmap';
  const lineWeight = calcEffectiveLineWeight(d, map);
  const opacity = d.lineOpacity / 100;
  const bindPopups = !isHeatmap;

  if (d.colorMode === 'solid') {
    drawSolidPolylines(map, analysis.dailySegments, d, dailySummary, lineWeight, opacity, bindPopups);
  } else {
    drawGradientPolylines(map, analysis.dailySegments, d, dailySummary, lineWeight, opacity, bindPopups);
  }

  drawDropoutConnectors(map, analysis.dropoutConnectors, d, lineWeight, opacity);
}

export function updateRoutePhysicalWeights(map, display) {
  const d = getActiveDisplay(display);
  if (!d.physicalWidth || d.renderMode === 'fog') return;
  const newWeight = calcEffectiveLineWeight(d, map);
  for (let i = 0; i < routeLayers.length; i++) {
    const layer = routeLayers[i];
    if (layer.setStyle && !layer.options.dashArray) {
      layer.setStyle({ weight: newWeight });
    }
  }
}
