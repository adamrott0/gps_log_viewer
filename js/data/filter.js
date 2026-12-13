import { haversineKm } from '../utils/geo.js';
import { SPEED_LIMITS, RENDER_LIMITS } from '../config.js';

export function filterByDateRange(points, fromTs, toTs) {
  if (!fromTs && !toTs) return points.slice();
  return points.filter(pt => {
    if (fromTs && pt.ts < fromTs) return false;
    if (toTs && pt.ts > toTs) return false;
    return true;
  });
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
  const fmt = dt => (
    `${dt.getFullYear()}-` +
    `${String(dt.getMonth() + 1).padStart(2, '0')}-` +
    `${String(dt.getDate()).padStart(2, '0')}`
  );

  if (preset === '7d') {
    return { fromDay: fmt(new Date(y, m - 1, d - 6)), toDay: latestKey };
  }
  if (preset === '30d') {
    return { fromDay: fmt(new Date(y, m - 1, d - 29)), toDay: latestKey };
  }
  if (preset === 'month') {
    return { fromDay: fmt(new Date(y, m - 1, 1)), toDay: latestKey };
  }
  if (preset === 'year') {
    return { fromDay: `${y}-01-01`, toDay: latestKey };
  }
  return null;
}
