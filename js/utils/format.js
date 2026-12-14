export function toLocalDayKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDayKey(dayKey) {
  return dayKey;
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
