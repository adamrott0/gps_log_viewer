import { escapeXml } from '../utils/format.js';
import { filterJumps, reduceStationaryNoise, markDropouts } from './cleaner.js';
import { filterByDateRange } from './filter.js';

export function prepareExportData(rawPoints, params, gpxOptions, dateRange) {
  let pts = rawPoints.map(pt => ({ ...pt, isDropout: false, stayDurationMs: 0 }));

  if (gpxOptions.cleanJumps) {
    pts = filterJumps(pts, params).points;
  }

  if (gpxOptions.cleanNoise) {
    pts = reduceStationaryNoise(pts, params).points;
  }

  if (gpxOptions.splitDropouts) {
    pts = markDropouts(pts, params).points;
  }

  if (gpxOptions.useFilter && dateRange) {
    pts = filterByDateRange(pts, dateRange.fromTs, dateRange.toTs);
  }

  const waypoints = gpxOptions.includeWaypoints
    ? pts.filter(pt => pt.note !== '')
    : [];

  const segments = [];
  let current = [];

  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (gpxOptions.splitDropouts && pt.isDropout && current.length > 0) {
      segments.push(current);
      current = [];
    }
    current.push(pt);
  }
  if (current.length > 0) {
    segments.push(current);
  }

  return {
    segments,
    waypoints,
    pointCount: pts.length,
    segmentCount: segments.length,
    waypointCount: waypoints.length
  };
}

export function buildGpxXml(prepared) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="GPS Tracker" xmlns="http://www.topografix.com/GPX/1/1">'
  ];

  for (let i = 0; i < prepared.waypoints.length; i++) {
    const wp = prepared.waypoints[i];
    lines.push(`  <wpt lat="${wp.lat}" lon="${wp.lon}">`);
    lines.push(`    <name>${escapeXml(wp.note)}</name>`);
    lines.push(`    <time>${new Date(wp.ts).toISOString()}</time>`);
    lines.push('  </wpt>');
  }

  lines.push('  <trk>');
  lines.push('    <name>Exportovaná trasa</name>');

  for (let s = 0; s < prepared.segments.length; s++) {
    const seg = prepared.segments[s];
    lines.push('    <trkseg>');
    for (let i = 0; i < seg.length; i++) {
      const pt = seg[i];
      lines.push(`      <trkpt lat="${pt.lat}" lon="${pt.lon}">`);
      lines.push(`        <time>${new Date(pt.ts).toISOString()}</time>`);
      lines.push('      </trkpt>');
    }
    lines.push('    </trkseg>');
  }

  lines.push('  </trk>');
  lines.push('</gpx>');
  return lines.join('\n');
}

export function downloadGpx(xml, filename = 'trasa_export.gpx') {
  const blob = new Blob([xml], { type: 'application/gpx+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
