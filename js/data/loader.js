import { toLocalDayKey } from '../utils/format.js';

export function normalizeRows(rows) {
  const points = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const ts = parseInt(row.timestamp, 10);
    const lat = parseFloat(row.latitude);
    const lon = parseFloat(row.longitude);
    if (Number.isNaN(ts) || Number.isNaN(lat) || Number.isNaN(lon)) continue;

    points.push({
      ts,
      lat,
      lon,
      dayKey: toLocalDayKey(ts),
      isDropout: false,
      stayDurationMs: 0
    });
  }

  points.sort((a, b) => a.ts - b.ts);
  return points;
}

export function parseCsvFile(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        const points = normalizeRows(results.data || []);
        resolve({ points });
      },
      error(err) {
        reject(err);
      }
    });
  });
}
