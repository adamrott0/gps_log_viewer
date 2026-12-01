import { toLocalDayKey } from '../utils/format.js';

export function normalizeRows(rows) {
  const points = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const ts = parseInt(row.timestamp, 10);
    const lat = parseFloat(row.latitude);
    const lon = parseFloat(row.longitude);
    if (Number.isNaN(ts) || Number.isNaN(lat) || Number.isNaN(lon)) continue;

    const eventId = row.event_id ? String(row.event_id).trim() : '';
    const note = row.note ? String(row.note).trim() : '';

    points.push({
      ts,
      lat,
      lon,
      dayKey: toLocalDayKey(ts),
      eventId,
      note,
      isImportant: Boolean(eventId || note),
      isDropout: false,
      stayDurationMs: 0
    });
  }

  points.sort((a, b) => a.ts - b.ts);
  return points;
}

export function extractDayKeys(points) {
  const seen = new Set();
  const keys = [];
  for (let i = 0; i < points.length; i++) {
    const key = points[i].dayKey;
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

export function parseCsvFile(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        const points = normalizeRows(results.data || []);
        const dayKeys = extractDayKeys(points);
        resolve({ points, dayKeys });
      },
      error(err) {
        reject(err);
      }
    });
  });
}
