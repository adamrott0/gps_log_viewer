import { haversineKm, haversineMeters } from '../utils/geo.js';
import { RENDER_LIMITS } from '../config.js';

function clonePoint(pt) {
  return { ...pt, isDropout: false, stayDurationMs: 0 };
}

export function filterJumps(points, params) {
  if (points.length === 0) {
    return { points: [], jumpsRemoved: 0 };
  }

  const maxSpeed = params.jumpMaxSpeedKmh;
  const maxReturnKm = params.jumpReturnMaxDistKm;
  const maxBurst = Math.max(1, Math.floor(params.jumpMaxBurst));

  const kept = [clonePoint(points[0])];
  let anchor = kept[0];
  let jumpsRemoved = 0;
  let i = 1;

  while (i < points.length) {
    const curr = points[i];

    const dKm = haversineKm(anchor.lat, anchor.lon, curr.lat, curr.lon);
    const dtHr = (curr.ts - anchor.ts) / 3600000;
    const isZeroDtJump = dtHr <= 0 && dKm > 0.2;
    const isSpeedJump = dtHr > 0 && dtHr < 1.0 && (dKm / dtHr) > maxSpeed;
    const isBounceCandidate = dtHr > 0 && dtHr < 0.25 && dKm > 0.25 && (dKm / dtHr) > 50;

    if (!isZeroDtJump && !isSpeedJump && !isBounceCandidate) {
      const cloned = clonePoint(curr);
      kept.push(cloned);
      anchor = cloned;
      i++;
      continue;
    }

    // look ahead to verify if position returns near anchor
    let returnIdx = -1;
    const limit = Math.min(i + maxBurst, points.length - 1);
    for (let j = i + 1; j <= limit; j++) {
      const next = points[j];
      const retKm = haversineKm(anchor.lat, anchor.lon, next.lat, next.lon);
      const retDtMs = next.ts - anchor.ts;
      const retDtHr = retDtMs / 3600000;

      if (isZeroDtJump || isSpeedJump) {
        const realisticSpeed = retDtHr > 0 && (retKm / retDtHr) <= maxSpeed;
        if (retKm <= maxReturnKm || realisticSpeed) {
          returnIdx = j;
          break;
        }
      } else if (retDtMs > 0 && retDtMs <= 180000 && retKm <= 0.15 && retKm < dKm * 0.4) {
        returnIdx = j;
        break;
      }
    }

    if (returnIdx !== -1) {
      jumpsRemoved += returnIdx - i;
      i = returnIdx;
    } else {
      const cloned = clonePoint(curr);
      kept.push(cloned);
      anchor = cloned;
      i++;
    }
  }

  return { points: kept, jumpsRemoved };
}

export function detectPoiVisits(points, poiList, params) {
  if (points.length === 0 || poiList.length === 0) return [];

  const graceMs = params.poiGracePeriodMin * 60000;
  const log = [];

  for (let pIdx = 0; pIdx < poiList.length; pIdx++) {
    const poi = poiList[pIdx];
    const nearbyExitDistM = Math.max(poi.radius * 2, params.dropoutMinDistM);
    const maxLatDelta = (poi.radius / 111000) * 1.1;
    const maxAbsLat = Math.abs(poi.lat) + maxLatDelta;
    const minCos = maxAbsLat >= 89.9 ? 0 : Math.cos((maxAbsLat * Math.PI) / 180);
    const maxLonDelta = minCos > 1e-4 ? maxLatDelta / minCos : 360;
    let activeVisit = null;

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      let dLon = Math.abs(pt.lon - poi.lon);
      if (dLon > 180) dLon = 360 - dLon;
      const inBbox = Math.abs(pt.lat - poi.lat) <= maxLatDelta && dLon <= maxLonDelta;
      if (!inBbox && !activeVisit) continue;

      const distM = inBbox ? haversineMeters(poi.lat, poi.lon, pt.lat, pt.lon) : Infinity;

      if (distM <= poi.radius) {
        if (!activeVisit) {
          activeVisit = {
            entryTs: pt.ts,
            lastInsideTs: pt.ts,
            lastInsidePt: pt,
            sawOutside: false
          };
        } else if (activeVisit.sawOutside && pt.ts - activeVisit.lastInsideTs > graceMs) {
          log.push({
            id: poi.id,
            name: poi.name,
            entryTs: activeVisit.entryTs,
            exitTs: activeVisit.lastInsideTs
          });
          activeVisit = {
            entryTs: pt.ts,
            lastInsideTs: pt.ts,
            lastInsidePt: pt,
            sawOutside: false
          };
        } else {
          activeVisit.lastInsideTs = pt.ts;
          activeVisit.lastInsidePt = pt;
          activeVisit.sawOutside = false;
        }
      } else if (activeVisit) {
        if (pt.ts - activeVisit.lastInsideTs > graceMs) {
          const jumpFromLastM = haversineMeters(
            activeVisit.lastInsidePt.lat,
            activeVisit.lastInsidePt.lon,
            pt.lat,
            pt.lon
          );
          const exitTs = !activeVisit.sawOutside && jumpFromLastM <= nearbyExitDistM
            ? pt.ts
            : activeVisit.lastInsideTs;

          log.push({
            id: poi.id,
            name: poi.name,
            entryTs: activeVisit.entryTs,
            exitTs
          });
          activeVisit = null;
        } else {
          activeVisit.sawOutside = true;
        }
      }
    }

    if (activeVisit) {
      log.push({
        id: poi.id,
        name: poi.name,
        entryTs: activeVisit.entryTs,
        exitTs: activeVisit.lastInsideTs
      });
    }
  }

  return log;
}

export function reduceStationaryNoise(points, params) {
  if (points.length === 0) {
    return { points: [], noiseRemoved: 0, noiseClusters: 0 };
  }

  const radiusM = params.noiseRadiusM;
  const minTimeMs = params.noiseMinTimeMin * 60000;
  const maxGapMs = RENDER_LIMITS.maxSegmentGapMs;

  const result = [];
  let noiseRemoved = 0;
  let noiseClusters = 0;
  let cluster = [clonePoint(points[0])];

  function flushCluster() {
    const len = cluster.length;
    if (len === 0) return;

    const durationMs = cluster[len - 1].ts - cluster[0].ts;
    if (len > 2 && durationMs >= minTimeMs) {
      noiseClusters++;
      result.push(cluster[0]);
      noiseRemoved += len - 2;

      const lastPt = cluster[len - 1];
      lastPt.stayDurationMs = durationMs;
      result.push(lastPt);
    } else {
      for (let k = 0; k < len; k++) {
        result.push(cluster[k]);
      }
    }
  }

  for (let i = 1; i < points.length; i++) {
    const pt = clonePoint(points[i]);
    const origin = cluster[0];
    const prev = cluster[cluster.length - 1];
    const distM = haversineMeters(origin.lat, origin.lon, pt.lat, pt.lon);
    const gapMs = pt.ts - prev.ts;

    if (distM <= radiusM && gapMs <= maxGapMs) {
      cluster.push(pt);
    } else {
      flushCluster();
      cluster = [pt];
    }
  }

  flushCluster();

  return { points: result, noiseRemoved, noiseClusters };
}

export function markDropouts(points, params, inPlace = false) {
  if (points.length === 0) {
    return { points: [], dropouts: 0 };
  }

  const minTimeMs = params.dropoutMinTimeMin * 60000;
  const minDistM = params.dropoutMinDistM;
  const maxDistM = params.dropoutMaxDistM || 0;

  let result;
  if (inPlace) {
    result = points;
    for (let i = 0; i < result.length; i++) {
      result[i].isDropout = false;
    }
  } else {
    result = points.map(pt => ({ ...pt, isDropout: false }));
  }

  let dropouts = 0;

  for (let i = 1; i < result.length; i++) {
    const prev = result[i - 1];
    const curr = result[i];
    const dtMs = curr.ts - prev.ts;
    const distM = haversineMeters(prev.lat, prev.lon, curr.lat, curr.lon);

    if ((dtMs > minTimeMs && distM > minDistM) || (maxDistM > 0 && distM > maxDistM)) {
      curr.isDropout = true;
      dropouts++;
    }
  }

  return { points: result, dropouts };
}

export function runCleaningPipeline(rawPoints, params, options, pois) {
  if (rawPoints.length === 0) {
    return {
      postJumpPoints: [],
      cleanPoints: [],
      poiLog: [],
      stats: { jumpsRemoved: 0, noiseRemoved: 0, noiseClusters: 0, dropouts: 0 }
    };
  }

  const jumpResult = options.cleanJumps
    ? filterJumps(rawPoints, params)
    : { points: rawPoints.map(clonePoint), jumpsRemoved: 0 };

  const poiLog = detectPoiVisits(jumpResult.points, pois, params);

  const noiseResult = options.cleanNoise
    ? reduceStationaryNoise(jumpResult.points, params)
    : { points: jumpResult.points.map(clonePoint), noiseRemoved: 0, noiseClusters: 0 };

  const dropoutResult = markDropouts(noiseResult.points, params, true);

  return {
    postJumpPoints: jumpResult.points,
    cleanPoints: dropoutResult.points,
    poiLog,
    stats: {
      jumpsRemoved: jumpResult.jumpsRemoved,
      noiseRemoved: noiseResult.noiseRemoved,
      noiseClusters: noiseResult.noiseClusters,
      dropouts: dropoutResult.dropouts
    }
  };
}
