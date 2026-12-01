import { parseDateTimeInput } from '../utils/format.js';

export function getDateFilterRange() {
  const dateFrom = document.getElementById('dateFrom').value;
  const timeFrom = document.getElementById('timeFrom').value;
  const dateTo = document.getElementById('dateTo').value;
  const timeTo = document.getElementById('timeTo').value;

  const fromTs = parseDateTimeInput(dateFrom, timeFrom, false);
  const toTs = parseDateTimeInput(dateTo, timeTo, true);

  return {
    fromTs,
    toTs,
    hasFilter: Boolean(fromTs || toTs)
  };
}

export function setFilterToDay(dayKey) {
  document.getElementById('dateFrom').value = dayKey || '';
  document.getElementById('timeFrom').value = '';
  document.getElementById('dateTo').value = dayKey || '';
  document.getElementById('timeTo').value = '';
  document.getElementById('graphDaySelect').value = dayKey || '';
}

export function clearDateFilterInputs() {
  document.getElementById('dateFrom').value = '';
  document.getElementById('timeFrom').value = '';
  document.getElementById('dateTo').value = '';
  document.getElementById('timeTo').value = '';
  document.getElementById('graphDaySelect').value = '';
}

export function initFilterControls({ onFilterChange }) {
  const ids = ['dateFrom', 'timeFrom', 'dateTo', 'timeTo'];
  for (let i = 0; i < ids.length; i++) {
    document.getElementById(ids[i]).addEventListener('change', () => {
      onFilterChange();
    });
  }

  document.getElementById('clearDateFilterBtn').addEventListener('click', () => {
    clearDateFilterInputs();
    onFilterChange();
  });
}
