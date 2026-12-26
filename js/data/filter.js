import { haversineKm } from '../utils/geo.js';
import { toLocalDayKey } from '../utils/format.js';
import { SPEED_LIMITS, RENDER_LIMITS, DEFAULT_DISPLAY } from '../config.js';

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const METERS_PER_DEG_LAT = EARTH_RADIUS_M * DEG_TO_RAD;
const DEFAULT_EXPLORED_WIDTH_M = DEFAULT_DISPLAY.modes.fog.physicalWidthMeters;
const DEFAULT_EXPLORED_CELL_M = 25;

export function filterByDateRange(points, fromTs, toTs) {
  if (!fromTs && !toTs) return points.slice();
  return points.filter(pt => {
    if (fromTs && pt.ts < fromTs) return false;
    if (toTs && pt.ts > toTs) return false;
    return true;
  });
}

// equal-area sinusoidal grid + exact capsule scanline rasterization (skips dropouts)
export function computeExploredProgress(
  points,
  widthMeters = DEFAULT_EXPLORED_WIDTH_M,
  cellMeters = DEFAULT_EXPLORED_CELL_M
) {
  if (!points || points.length === 0) {
    return { totalKm2: 0, daily: [], byDay: {} };
  }

  const radiusM = Math.max(1, widthMeters / 2);
  const s = Math.max(5, cellMeters);
  const r2 = radiusM * radiusM;
  const minStepSq = (s * 0.25) * (s * 0.25);
  const cellAreaKm2 = (s * s) / 1e6;

  const rowBias = Math.ceil((Math.PI * 0.5 * EARTH_RADIUS_M + radiusM) / s) + 16;
  const colStride = Math.ceil((2 * Math.PI * EARTH_RADIUS_M) / s) + 16;
  const visited = new Set();

  function markRowSpan(row, xMin, xMax, colsInRow) {
    const cMin = Math.ceil(xMin / s - 0.5);
    const cMax = Math.floor(xMax / s - 0.5);
    if (cMin > cMax) return;
    const rowBase = (row + rowBias) * colStride;
    for (let c = cMin; c <= cMax; c++) {
      let wc = c % colsInRow;
      if (wc < 0) wc += colsInRow;
      visited.add(rowBase + wc);
    }
  }

  function stampDisk(lat, lon) {
    const y0 = lat * METERS_PER_DEG_LAT;
    const rMin = Math.floor((y0 - radiusM) / s);
    const rMax = Math.floor((y0 + radiusM) / s);

    for (let row = rMin; row <= rMax; row++) {
      const yc = (row + 0.5) * s;
      const dy = yc - y0;
      const rem = r2 - dy * dy;
      if (rem < 0) continue;

      const latRad = yc / EARTH_RADIUS_M;
      if (Math.abs(latRad) >= Math.PI * 0.5) continue;
      const cosRow = Math.cos(latRad);
      if (cosRow <= 1e-6) {
        visited.add((row + rowBias) * colStride);
        continue;
      }

      const xScale = METERS_PER_DEG_LAT * cosRow;
      const colsInRow = Math.max(1, Math.round((360 * xScale) / s));
      const x0 = lon * xScale;
      const halfX = Math.sqrt(rem);
      markRowSpan(row, x0 - halfX, x0 + halfX, colsInRow);
    }
  }

  function stampCapsule(lat1, lon1, lat2, lon2) {
    let dLon = lon2 - lon1;
    if (dLon > 180) dLon -= 360;
    else if (dLon < -180) dLon += 360;
    const lon2u = lon1 + dLon;

    const y1 = lat1 * METERS_PER_DEG_LAT;
    const y2 = lat2 * METERS_PER_DEG_LAT;
    const dySeg = y2 - y1;

    const rMin = Math.floor((Math.min(y1, y2) - radiusM) / s);
    const rMax = Math.floor((Math.max(y1, y2) + radiusM) / s);

    for (let row = rMin; row <= rMax; row++) {
      const yc = (row + 0.5) * s;
      const latRad = yc / EARTH_RADIUS_M;
      if (Math.abs(latRad) >= Math.PI * 0.5) continue;
      const cosRow = Math.cos(latRad);
      if (cosRow <= 1e-6) {
        visited.add((row + rowBias) * colStride);
        continue;
      }

      const xScale = METERS_PER_DEG_LAT * cosRow;
      const colsInRow = Math.max(1, Math.round((360 * xScale) / s));
      const x1 = lon1 * xScale;
      const x2 = lon2u * xScale;
      const dxSeg = x2 - x1;
      const len2 = dxSeg * dxSeg + dySeg * dySeg;

      let minX = Infinity;
      let maxX = -Infinity;

      const d1 = yc - y1;
      const rem1 = r2 - d1 * d1;
      if (rem1 >= 0) {
        const h1 = Math.sqrt(rem1);
        if (x1 - h1 < minX) minX = x1 - h1;
        if (x1 + h1 > maxX) maxX = x1 + h1;
      }

      const d2 = yc - y2;
      const rem2 = r2 - d2 * d2;
      if (rem2 >= 0) {
        const h2 = Math.sqrt(rem2);
        if (x2 - h2 < minX) minX = x2 - h2;
        if (x2 + h2 > maxX) maxX = x2 + h2;
      }

      if (len2 > 1e-9) {
        if (Math.abs(dySeg) <= 1e-9) {
          if (rem1 >= 0) {
            const sxMin = Math.min(x1, x2);
            const sxMax = Math.max(x1, x2);
            if (sxMin < minX) minX = sxMin;
            if (sxMax > maxX) maxX = sxMax;
          }
        } else {
          const len = Math.sqrt(len2);
          const xCenter = x1 + (d1 * dxSeg) / dySeg;
          const halfW = (radiusM * len) / Math.abs(dySeg);
          let sxMin = xCenter - halfW;
          let sxMax = xCenter + halfW;

          if (Math.abs(dxSeg) <= 1e-9) {
            const t = d1 / dySeg;
            if (t < 0 || t > 1) {
              sxMin = Infinity;
              sxMax = -Infinity;
            }
          } else {
            const b0 = x1 - (d1 * dySeg) / dxSeg;
            const b1 = x1 + (len2 - d1 * dySeg) / dxSeg;
            const tMin = Math.min(b0, b1);
            const tMax = Math.max(b0, b1);
            if (tMin > sxMin) sxMin = tMin;
            if (tMax < sxMax) sxMax = tMax;
          }

          if (sxMin <= sxMax) {
            if (sxMin < minX) minX = sxMin;
            if (sxMax > maxX) maxX = sxMax;
          }
        }
      }

      if (minX <= maxX) {
        markRowSpan(row, minX, maxX, colsInRow);
      }
    }
  }

  const daily = [];
  const byDay = {};
  let currentDay = points[0].dayKey;
  let dayStartCells = 0;

  function recordDay(dayKey) {
    const newKm2 = (visited.size - dayStartCells) * cellAreaKm2;
    const cumKm2 = visited.size * cellAreaKm2;
    if (byDay[dayKey]) {
      byDay[dayKey].newAreaKm2 += newKm2;
      byDay[dayKey].cumulativeAreaKm2 = cumKm2;
    } else {
      const entry = { dayKey, newAreaKm2: newKm2, cumulativeAreaKm2: cumKm2 };
      byDay[dayKey] = entry;
      daily.push(entry);
    }
    dayStartCells = visited.size;
  }

  let anchorLat = points[0].lat;
  let anchorLon = points[0].lon;
  let segHasMoved = false;
  stampDisk(anchorLat, anchorLon);

  for (let i = 1; i < points.length; i++) {
    const pt = points[i];

    if (pt.dayKey !== currentDay) {
      if (segHasMoved) {
        const prev = points[i - 1];
        stampCapsule(anchorLat, anchorLon, prev.lat, prev.lon);
        anchorLat = prev.lat;
        anchorLon = prev.lon;
        segHasMoved = false;
      }
      recordDay(currentDay);
      currentDay = pt.dayKey;
    }

    if (pt.isDropout) {
      if (segHasMoved) {
        const prev = points[i - 1];
        stampCapsule(anchorLat, anchorLon, prev.lat, prev.lon);
      }
      anchorLat = pt.lat;
      anchorLon = pt.lon;
      segHasMoved = false;
      stampDisk(anchorLat, anchorLon);
      continue;
    }

    const dLatM = (pt.lat - anchorLat) * METERS_PER_DEG_LAT;
    let dLonDeg = pt.lon - anchorLon;
    if (dLonDeg > 180) dLonDeg -= 360;
    else if (dLonDeg < -180) dLonDeg += 360;
    const dLonM = dLonDeg * METERS_PER_DEG_LAT * Math.cos(anchorLat * DEG_TO_RAD);

    if (dLatM * dLatM + dLonM * dLonM >= minStepSq) {
      stampCapsule(anchorLat, anchorLon, pt.lat, pt.lon);
      anchorLat = pt.lat;
      anchorLon = pt.lon;
      segHasMoved = false;
    } else {
      segHasMoved = true;
    }
  }

  if (segHasMoved) {
    const last = points[points.length - 1];
    stampCapsule(anchorLat, anchorLon, last.lat, last.lon);
  }
  recordDay(currentDay);

  return {
    totalKm2: visited.size * cellAreaKm2,
    daily,
    byDay
  };
}

export function computeExploredAreaKm2(
  points,
  widthMeters = DEFAULT_EXPLORED_WIDTH_M,
  cellMeters = DEFAULT_EXPLORED_CELL_M
) {
  return computeExploredProgress(points, widthMeters, cellMeters).totalKm2;
}

export function computeMovementStats(points) {
  const stats = {
    totalDist: 0,
    distWalk: 0,
    timeWalk: 0,
    distBike: 0,
    timeBike: 0,
    distCar: 0,
    timeCar: 0
  };

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];

    // dropouts never count into statistics
    if (curr.isDropout) continue;

    const dtMs = curr.ts - prev.ts;
    if (dtMs <= 0) continue;

    const isVerifiedStay = curr.stayDurationMs > 0;
    if (!isVerifiedStay && dtMs >= RENDER_LIMITS.maxSegmentGapMs) continue;

    const dKm = haversineKm(prev.lat, prev.lon, curr.lat, curr.lon);
    const dtHr = dtMs / 3600000;
    const speed = isVerifiedStay ? 0 : dKm / dtHr;

    stats.totalDist += dKm;

    if (speed < SPEED_LIMITS.walkMaxKmh) {
      stats.distWalk += dKm;
      stats.timeWalk += dtHr;
    } else if (speed < SPEED_LIMITS.bikeMaxKmh) {
      stats.distBike += dKm;
      stats.timeBike += dtHr;
    } else {
      stats.distCar += dKm;
      stats.timeCar += dtHr;
    }
  }

  return stats;
}

export function computePoiStats(poiLog, pois, fromTs, toTs) {
  const map = {};
  for (let i = 0; i < pois.length; i++) {
    const p = pois[i];
    map[p.id] = { id: p.id, name: p.name, visits: 0, hours: 0 };
  }

  for (let i = 0; i < poiLog.length; i++) {
    const visit = poiLog[i];
    if (!map[visit.id]) continue;

    const start = fromTs ? Math.max(visit.entryTs, fromTs) : visit.entryTs;
    const end = toTs ? Math.min(visit.exitTs, toTs) : visit.exitTs;
    if (end < start) continue;

    map[visit.id].visits++;
    map[visit.id].hours += (end - start) / 3600000;
  }

  return pois.map(p => map[p.id]);
}

export function computeDailySummary(points) {
  const summary = {};
  let prev = null;

  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const key = curr.dayKey;

    if (!summary[key]) {
      summary[key] = {
        dayKey: key,
        distance: 0,
        durationMs: 0,
        points: 0,
        minLat: curr.lat,
        maxLat: curr.lat,
        minLon: curr.lon,
        maxLon: curr.lon
      };
    }

    const day = summary[key];
    day.points++;
    if (curr.lat < day.minLat) day.minLat = curr.lat;
    if (curr.lat > day.maxLat) day.maxLat = curr.lat;
    if (curr.lon < day.minLon) day.minLon = curr.lon;
    if (curr.lon > day.maxLon) day.maxLon = curr.lon;

    if (prev && !curr.isDropout) {
      const dtMs = curr.ts - prev.ts;
      const isVerifiedStay = curr.stayDurationMs > 0;
      if (dtMs > 0 && (isVerifiedStay || dtMs < RENDER_LIMITS.maxSegmentGapMs)) {
        day.distance += haversineKm(prev.lat, prev.lon, curr.lat, curr.lon);
        day.durationMs += dtMs;
      }
    }

    prev = curr;
  }

  return summary;
}

export function getSortedDayKeys(dailySummary) {
  return Object.keys(dailySummary || {}).sort();
}

export function getAdjacentDayKey(sortedDayKeys, currentFromDate, currentToDate, direction) {
  if (!sortedDayKeys || sortedDayKeys.length === 0) return null;

  if (currentFromDate && currentFromDate === currentToDate) {
    const idx = sortedDayKeys.indexOf(currentFromDate);
    if (idx !== -1) {
      return sortedDayKeys[idx + direction] || null;
    }
    if (direction < 0) {
      for (let i = sortedDayKeys.length - 1; i >= 0; i--) {
        if (sortedDayKeys[i] < currentFromDate) return sortedDayKeys[i];
      }
      return null;
    }
    for (let i = 0; i < sortedDayKeys.length; i++) {
      if (sortedDayKeys[i] > currentFromDate) return sortedDayKeys[i];
    }
    return null;
  }

  if (direction < 0) {
    if (currentFromDate) {
      for (let i = sortedDayKeys.length - 1; i >= 0; i--) {
        if (sortedDayKeys[i] < currentFromDate) return sortedDayKeys[i];
      }
      return null;
    }
    return sortedDayKeys[sortedDayKeys.length - 1];
  }

  if (currentToDate) {
    for (let i = 0; i < sortedDayKeys.length; i++) {
      if (sortedDayKeys[i] > currentToDate) return sortedDayKeys[i];
    }
    return null;
  }
  return sortedDayKeys[0];
}

export function computePresetDateRange(sortedDayKeys, preset) {
  if (!sortedDayKeys || sortedDayKeys.length === 0) return null;

  const latestKey = sortedDayKeys[sortedDayKeys.length - 1];
  const [y, m, d] = latestKey.split('-').map(Number);

  if (preset === '7d') {
    return { fromDay: toLocalDayKey(new Date(y, m - 1, d - 6).getTime()), toDay: latestKey };
  }
  if (preset === '30d') {
    return { fromDay: toLocalDayKey(new Date(y, m - 1, d - 29).getTime()), toDay: latestKey };
  }
  if (preset === 'month') {
    return { fromDay: toLocalDayKey(new Date(y, m - 1, 1).getTime()), toDay: latestKey };
  }
  if (preset === 'year') {
    return { fromDay: `${y}-01-01`, toDay: latestKey };
  }
  return null;
}
