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

export function getRawDateInputValues() {
  return {
    dateFrom: document.getElementById('dateFrom').value,
    dateTo: document.getElementById('dateTo').value
  };
}

export function setDateRangeInputs(fromDay, toDay) {
  document.getElementById('dateFrom').value = fromDay || '';
  document.getElementById('timeFrom').value = '';
  document.getElementById('dateTo').value = toDay || '';
  document.getElementById('timeTo').value = '';
}

export function setFilterToDay(dayKey) {
  setDateRangeInputs(dayKey, dayKey);
}

export function clearDateFilterInputs() {
  setDateRangeInputs('', '');
}

export function initFilterControls({ onFilterChange, onStepDay, onPreset }) {
  const ids = ['dateFrom', 'timeFrom', 'dateTo', 'timeTo'];
  for (let i = 0; i < ids.length; i++) {
    document.getElementById(ids[i]).addEventListener('change', () => {
      onFilterChange();
    });
  }

  document.getElementById('prevDayBtn').addEventListener('click', () => {
    if (onStepDay) onStepDay(-1);
  });

  document.getElementById('nextDayBtn').addEventListener('click', () => {
    if (onStepDay) onStepDay(1);
  });

  const presetBtns = document.querySelectorAll('.preset-btn');
  for (let i = 0; i < presetBtns.length; i++) {
    presetBtns[i].addEventListener('click', e => {
      const preset = e.currentTarget.dataset.preset;
      if (preset && onPreset) onPreset(preset);
    });
  }

  document.getElementById('clearDateFilterBtn').addEventListener('click', () => {
    clearDateFilterInputs();
    onFilterChange();
  });
}
