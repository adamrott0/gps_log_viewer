export function toLocalDayKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// dayKey 'YYYY-MM-DD' -> '1. 6. 2025'
export function formatDayKey(dayKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey || '');
  if (!m) return dayKey || '';
  return `${parseInt(m[3], 10)}. ${parseInt(m[2], 10)}. ${m[1]}`;
}

// accepts '1. 6. 2025', '01.06.2025', '1/6/2025', '1-6-2025' or '2025-06-01'; returns 'YYYY-MM-DD' or null
export function parseDisplayDate(str) {
  const s = String(str || '').trim();
  if (!s) return null;
  let y;
  let mo;
  let d;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    [, y, mo, d] = m;
  } else {
    m = /^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})$/.exec(s);
    if (!m) return null;
    [, d, mo, y] = m;
  }
  const yi = parseInt(y, 10);
  const mi = parseInt(mo, 10);
  const di = parseInt(d, 10);
  const date = new Date(yi, mi - 1, di);
  if (date.getFullYear() !== yi || date.getMonth() !== mi - 1 || date.getDate() !== di) return null;
  return `${yi}-${String(mi).padStart(2, '0')}-${String(di).padStart(2, '0')}`;
}

// accepts '14:30', '14.30', '1430', '9:05' or '9'; returns 'HH:MM' (24h) or null
export function parseDisplayTime(str) {
  const s = String(str || '').trim();
  if (!s) return null;
  let m = /^(\d{1,2})(?:\s*[:.]\s*(\d{2}))?$/.exec(s);
  if (!m) m = /^(\d{2})(\d{2})$/.exec(s);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function parseDateTimeInput(dateVal, timeVal, isEnd) {
  if (!dateVal) return null;
  let t = timeVal;
  if (!t) {
    t = isEnd ? '23:59:59' : '00:00:00';
  } else if (t.length === 5) {
    t += isEnd ? ':59' : ':00';
  }
  const d = new Date(`${dateVal}T${t}`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
