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
    distIdle: 0,
    timeIdle: 0,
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

    if (speed < SPEED_LIMITS.idleMaxKmh) {
      stats.distIdle += dKm;
      stats.timeIdle += dtHr;
    } else if (speed < SPEED_LIMITS.walkMaxKmh) {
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
