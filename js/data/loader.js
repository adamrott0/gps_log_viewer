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

export function parseCsvText(text) {
  const results = Papa.parse(text, {
    header: true,
    skipEmptyLines: true
  });
  return normalizeRows(results.data || []);
}

export async function parseCsvFile(file) {
  const text = await file.text();
  const points = parseCsvText(text);
  return { points, text, name: file.name };
}
