export function toLocalDayKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDayKey(dayKey) {
  const parts = dayKey.split('-');
  if (parts.length !== 3) return dayKey;
  return `${parseInt(parts[2], 10)}. ${parseInt(parts[1], 10)}. ${parts[0]}`;
}

export function formatDateTimeShort(ts) {
  return new Date(ts).toLocaleString('cs-CZ', {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatDateTimeFull(ts) {
  return new Date(ts).toLocaleString('cs-CZ');
}

export function formatTimeHM(ts) {
  return new Date(ts).toLocaleTimeString('cs-CZ', {
    hour: '2-digit',
    minute: '2-digit'
  });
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

export function escapeXml(str) {
  return escapeHtml(str).replace(/&#39;/g, '&apos;');
}
