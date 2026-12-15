import { parseDateTimeInput, formatDayKey, parseDisplayDate, parseDisplayTime } from '../utils/format.js';

const DATE_IDS = ['dateFrom', 'dateTo'];
const TIME_IDS = ['timeFrom', 'timeTo'];

function readDate(id) {
  return parseDisplayDate(document.getElementById(id).value) || '';
}

function readTime(id) {
  return parseDisplayTime(document.getElementById(id).value) || '';
}

function setDateText(id, dayKey) {
  const el = document.getElementById(id);
  el.value = dayKey ? formatDayKey(dayKey) : '';
  el.classList.remove('input-invalid');
}

function setTimeText(id, value) {
  const el = document.getElementById(id);
  el.value = value || '';
  el.classList.remove('input-invalid');
}

// normalizes typed text to the display format and flags unparseable input
function normalizeField(el, parse, format) {
  const raw = el.value.trim();
  if (!raw) {
    el.value = '';
    el.classList.remove('input-invalid');
    return;
  }
  const parsed = parse(raw);
  el.classList.toggle('input-invalid', !parsed);
  if (parsed) el.value = format(parsed);
}

export function getDateFilterRange() {
  const fromTs = parseDateTimeInput(readDate('dateFrom'), readTime('timeFrom'), false);
  const toTs = parseDateTimeInput(readDate('dateTo'), readTime('timeTo'), true);

  return {
    fromTs,
    toTs,
    hasFilter: Boolean(fromTs || toTs)
  };
}

export function getRawDateInputValues() {
  return {
    dateFrom: readDate('dateFrom'),
    dateTo: readDate('dateTo')
  };
}

export function setDateRangeInputs(fromDay, toDay) {
  setDateText('dateFrom', fromDay);
  setTimeText('timeFrom', '');
  setDateText('dateTo', toDay);
  setTimeText('timeTo', '');
}

export function setFilterToDay(dayKey) {
  setDateRangeInputs(dayKey, dayKey);
}

export function clearDateFilterInputs() {
  setDateRangeInputs('', '');
}

function initDatePicker(textId, onFilterChange) {
  const textEl = document.getElementById(textId);
  const picker = document.getElementById(`${textId}Picker`);

  const syncPickerValue = () => {
    picker.value = readDate(textId);
  };
  picker.addEventListener('focus', syncPickerValue);
  picker.addEventListener('click', () => {
    syncPickerValue();
    if (typeof picker.showPicker === 'function') {
      try {
        picker.showPicker();
      } catch (e) {
        // ignore browsers that open the picker natively or block showPicker
      }
    }
  });
  picker.addEventListener('change', () => {
    if (!picker.value) return;
    setDateText(textId, picker.value);
    onFilterChange();
  });

  textEl.addEventListener('change', () => {
    normalizeField(textEl, parseDisplayDate, formatDayKey);
    onFilterChange();
  });
}

export function initFilterControls({ onFilterChange, onStepDay, onPreset }) {
  for (let i = 0; i < DATE_IDS.length; i++) {
    initDatePicker(DATE_IDS[i], onFilterChange);
  }

  for (let i = 0; i < TIME_IDS.length; i++) {
    const el = document.getElementById(TIME_IDS[i]);
    el.addEventListener('change', () => {
      normalizeField(el, parseDisplayTime, v => v);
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
