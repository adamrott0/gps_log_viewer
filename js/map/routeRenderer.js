import { RENDER_LIMITS } from '../config.js';
import { haversineKm, calcEffectiveLineWeight } from '../utils/geo.js';
import { getTimeGradientColor, getSpeedColor, getOrCreateEventColor } from '../utils/colors.js';
import { formatDayKey, formatDateTimeFull, escapeHtml } from '../utils/format.js';

let routeLayers = [];
let eventLayers = {};

export function clearRouteLayers(map) {
  for (let i = 0; i < routeLayers.length; i++) {
    map.removeLayer(routeLayers[i]);
  }
  routeLayers = [];

  const evValues = Object.values(eventLayers);
  for (let i = 0; i < evValues.length; i++) {
    map.removeLayer(evValues[i]);
  }
  eventLayers = {};
}

export function analyzePointsForRender(points, eventColorsMap, dropoutMode) {
  const dailySegments = [];
  const fogSegments = [];
  const dropoutConnectors = [];
  const graphDataMap = {};
  const eventsData = {};
  const waypoints = [];

  let currentDay = '';
  let currentPts = [];
  let currentTimes = [];
  let currentFogPts = [];
  let prevPt = null;
  let activeEvent = null;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const latlng = [pt.lat, pt.lon];

    // fog always splits on dropouts
    if (pt.isDropout && currentFogPts.length > 0) {
      fogSegments.push(currentFogPts);
      currentFogPts = [];
    }
    currentFogPts.push(latlng);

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

    // speed chart series
    if (!graphDataMap[pt.dayKey]) {
      graphDataMap[pt.dayKey] = { speeds: [], latlngs: [] };
    }
    const gd = graphDataMap[pt.dayKey];
    let currentSpeed = 0;

    if (prevPt) {
      const dtMs = pt.ts - prevPt.ts;
      if (pt.isDropout && dropoutMode !== 'ignore') {
        gd.speeds.push({ x: prevPt.ts + 1000, y: 0 });
        gd.latlngs.push([prevPt.lat, prevPt.lon]);
        gd.speeds.push({ x: pt.ts - 1000, y: 0 });
        gd.latlngs.push([prevPt.lat, prevPt.lon]);
      } else if (dtMs > 0 && dtMs < RENDER_LIMITS.maxSegmentGapMs && pt.stayDurationMs === 0) {
        const dKm = haversineKm(prevPt.lat, prevPt.lon, pt.lat, pt.lon);
        currentSpeed = Math.min(dKm / (dtMs / 3600000), RENDER_LIMITS.maxSpeedScaleKmh);
      }
    }
    gd.speeds.push({ x: pt.ts, y: currentSpeed });
    gd.latlngs.push(latlng);

    // events and waypoints
    if (pt.eventId.endsWith('_START')) {
      activeEvent = pt.eventId.slice(0, -6);
      const color = getOrCreateEventColor(eventColorsMap, activeEvent);
      eventsData[activeEvent] = { points: [latlng], color, startTime: pt.ts, endTime: pt.ts };
    } else if (pt.eventId.endsWith('_END')) {
      if (activeEvent && eventsData[activeEvent]) {
        eventsData[activeEvent].endTime = pt.ts;
        eventsData[activeEvent].points.push(latlng);
      }
      activeEvent = null;
    } else if (activeEvent) {
      if (!eventsData[activeEvent]) {
        const color = getOrCreateEventColor(eventColorsMap, activeEvent);
        eventsData[activeEvent] = { points: [], color, startTime: pt.ts, endTime: pt.ts };
      }
      eventsData[activeEvent].points.push(latlng);
      eventsData[activeEvent].endTime = pt.ts;
    }

    if (pt.note) {
      waypoints.push({ latlng, note: pt.note, time: pt.ts, event: activeEvent });
    }

    prevPt = pt;
  }

  if (currentPts.length > 0) {
    dailySegments.push({ dayKey: currentDay, points: currentPts, times: currentTimes });
  }
  if (currentFogPts.length > 0) {
    fogSegments.push(currentFogPts);
  }

  return { dailySegments, fogSegments, dropoutConnectors, graphDataMap, eventsData, waypoints };
}

function buildDayPopupHtml(dayKey, dailySummary) {
  const st = dailySummary[dayKey];
  const label = formatDayKey(dayKey);
  if (!st) return `<b>Datum:</b> ${label}`;
  const avg = st.durationMs > 0 ? (st.distance / (st.durationMs / 3600000)).toFixed(1) : '0.0';
  return (
    `<div>` +
    `<b>Datum:</b> ${label}<br>` +
    `<b>Vzdálenost:</b> ${st.distance.toFixed(2)} km<br>` +
    `<b>Bodů:</b> ${st.points}<br>` +
    `<b>Prům. rychlost:</b> ${avg} km/h` +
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

  const dashColor = display.colorMode === 'solid' ? display.baseColor : '#666666';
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

function drawWaypoints(map, waypoints, eventsData) {
  for (let i = 0; i < waypoints.length; i++) {
    const wp = waypoints[i];
    const fillColor = wp.event && eventsData[wp.event] ? eventsData[wp.event].color : '#777777';
    const marker = L.circleMarker(wp.latlng, {
      radius: 6,
      fillColor,
      color: '#ffffff',
      weight: 2,
      fillOpacity: 1
    }).addTo(map);

    marker.bindPopup(
      `<div><b>${escapeHtml(wp.note)}</b><br><small>${formatDateTimeFull(wp.time)}</small></div>`
    );
    routeLayers.push(marker);
  }
}

export function renderMapLayers(map, analysis, display, dailySummary, checkedEvents) {
  clearRouteLayers(map);

  const isFog = display.renderMode === 'fog';
  const isHeatmap = display.renderMode === 'heatmap';

  // build event layers independently of showWaypoints
  const eventNames = Object.keys(analysis.eventsData);
  for (let i = 0; i < eventNames.length; i++) {
    const name = eventNames[i];
    const ev = analysis.eventsData[name];
    const layer = L.polyline(ev.points, { color: ev.color, weight: 7, opacity: 0.9 });
    eventLayers[name] = layer;
    if (!isFog && checkedEvents.has(name)) {
      layer.addTo(map);
    }
  }

  if (isFog) return;

  const lineWeight = calcEffectiveLineWeight(display, map);
  const opacity = display.lineOpacity / 100;
  const bindPopups = !isHeatmap;

  if (display.colorMode === 'solid') {
    drawSolidPolylines(map, analysis.dailySegments, display, dailySummary, lineWeight, opacity, bindPopups);
  } else {
    drawGradientPolylines(map, analysis.dailySegments, display, dailySummary, lineWeight, opacity, bindPopups);
  }

  drawDropoutConnectors(map, analysis.dropoutConnectors, display, lineWeight, opacity);

  if (display.showWaypoints) {
    drawWaypoints(map, analysis.waypoints, analysis.eventsData);
  }
}

export function setEventLayerVisible(map, eventName, visible) {
  const layer = eventLayers[eventName];
  if (!layer) return;
  if (visible) {
    layer.addTo(map);
  } else {
    map.removeLayer(layer);
  }
}

export function updateRoutePhysicalWeights(map, display) {
  if (!display.physicalWidth || display.renderMode === 'fog') return;
  const newWeight = calcEffectiveLineWeight(display, map);
  for (let i = 0; i < routeLayers.length; i++) {
    const layer = routeLayers[i];
    if (layer.setStyle && !(layer instanceof L.CircleMarker) && !layer.options.dashArray) {
      layer.setStyle({ weight: newWeight });
    }
  }
}
