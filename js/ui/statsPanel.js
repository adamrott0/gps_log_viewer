import { saveUiPrefs } from '../data/settingsStore.js';
import { formatDayKey } from '../utils/format.js';

export function renderStatsPanel(movementStats, pointCount, poiStats, exploredAreaKm2 = 0) {
  document.getElementById('statsSection').classList.remove('hidden');

  document.getElementById('exploredArea').textContent = exploredAreaKm2.toFixed(2);
  document.getElementById('totalDistance').textContent = movementStats.totalDist.toFixed(2);
  document.getElementById('distWalk').textContent = movementStats.distWalk.toFixed(1);
  document.getElementById('timeWalk').textContent = movementStats.timeWalk.toFixed(1);
  document.getElementById('distBike').textContent = movementStats.distBike.toFixed(1);
  document.getElementById('timeBike').textContent = movementStats.timeBike.toFixed(1);
  document.getElementById('distCar').textContent = movementStats.distCar.toFixed(1);
  document.getElementById('timeCar').textContent = movementStats.timeCar.toFixed(1);

  document.getElementById('pointCount').textContent = String(pointCount);

  const poiListEl = document.getElementById('poiStatsList');
  poiListEl.innerHTML = '';

  const activePois = poiStats.filter(p => p.visits > 0);
  if (activePois.length === 0) {
    poiListEl.classList.add('hidden');
    return;
  }

  poiListEl.classList.remove('hidden');
  for (let i = 0; i < activePois.length; i++) {
    const p = activePois[i];
    const row = document.createElement('div');
    row.className = 'row stats-text';

    const nameSpan = document.createElement('strong');
    nameSpan.className = 'poi-stat-name';
    nameSpan.textContent = p.name;

    const valSpan = document.createElement('span');
    valSpan.textContent = `${p.visits}× (${p.hours.toFixed(1)} h)`;

    row.appendChild(nameSpan);
    row.appendChild(valSpan);
    poiListEl.appendChild(row);
  }
}

let activeMetric = 'dist';
let activeSort = 'highest';
let activeCount = '10';

function syncToggleGroup(groupId, value) {
  const group = document.getElementById(groupId);
  if (!group || typeof group.querySelectorAll !== 'function') return;
  const btns = group.querySelectorAll('.mode-btn');
  for (let i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', btns[i].dataset.value === value);
  }
}

export function renderDaysList(dailySummary, onSelectDay) {
  const container = document.getElementById('daysListContainer');
  const entries = Object.values(dailySummary);

  if (entries.length === 0) {
    container.innerHTML = '<i>No data yet</i>';
    return;
  }

  if (activeSort === 'newest') {
    entries.sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  } else if (activeMetric === 'explored') {
    entries.sort((a, b) => ((b.newAreaKm2 || 0) - (a.newAreaKm2 || 0)) || (b.distance - a.distance));
  } else {
    entries.sort((a, b) => b.distance - a.distance);
  }

  const visible = activeCount === '10' ? entries.slice(0, 10) : entries;

  container.innerHTML = '';
  for (let i = 0; i < visible.length; i++) {
    const item = visible[i];
    const avg = item.durationMs > 0
      ? (item.distance / (item.durationMs / 3600000)).toFixed(1)
      : '0.0';

    const div = document.createElement('div');
    div.className = 'day-item';
    div.addEventListener('click', () => onSelectDay(item.dayKey));

    const left = document.createElement('span');
    const idxStrong = document.createElement('strong');
    idxStrong.textContent = `${i + 1}. `;
    left.appendChild(idxStrong);
    left.appendChild(document.createTextNode(formatDayKey(item.dayKey)));

    const right = document.createElement('span');
    right.className = 'day-meta';
    const primaryEl = document.createElement('strong');
    const secondaryEl = document.createElement('span');
    secondaryEl.className = 'day-avg';

    if (activeMetric === 'explored') {
      primaryEl.textContent = `${(item.newAreaKm2 || 0).toFixed(2)} km² `;
      secondaryEl.textContent = `(${item.distance.toFixed(1)} km)`;
    } else {
      primaryEl.textContent = `${item.distance.toFixed(1)} km `;
      secondaryEl.textContent = `(${avg} km/h)`;
    }

    right.appendChild(primaryEl);
    right.appendChild(secondaryEl);

    div.appendChild(left);
    div.appendChild(right);
    container.appendChild(div);
  }
}

export function syncDaysListControls(uiPrefs) {
  if (uiPrefs.dayListMetric === 'dist' || uiPrefs.dayListMetric === 'explored') {
    activeMetric = uiPrefs.dayListMetric;
  }
  if (uiPrefs.dayListSort === 'highest' || uiPrefs.dayListSort === 'newest') {
    activeSort = uiPrefs.dayListSort;
  }
  if (uiPrefs.dayListCount === '10' || uiPrefs.dayListCount === 'all') {
    activeCount = uiPrefs.dayListCount;
  }

  syncToggleGroup('dayMetricToggle', activeMetric);
  syncToggleGroup('daySortToggle', activeSort);
  syncToggleGroup('dayCountToggle', activeCount);
}

function bindToggleGroup(groupId, onSelect) {
  const group = document.getElementById(groupId);
  if (!group || typeof group.querySelectorAll !== 'function') return;
  const btns = group.querySelectorAll('.mode-btn');
  for (let i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', e => {
      const val = e.currentTarget.dataset.value;
      if (!val) return;
      onSelect(val);
    });
  }
}

export function initDaysListControls(uiPrefs, onDaysControlChange) {
  syncDaysListControls(uiPrefs);

  bindToggleGroup('dayMetricToggle', val => {
    if (val === activeMetric) return;
    activeMetric = val;
    uiPrefs.dayListMetric = val;
    syncToggleGroup('dayMetricToggle', val);
    saveUiPrefs(uiPrefs);
    onDaysControlChange();
  });

  bindToggleGroup('daySortToggle', val => {
    if (val === activeSort) return;
    activeSort = val;
    uiPrefs.dayListSort = val;
    syncToggleGroup('daySortToggle', val);
    saveUiPrefs(uiPrefs);
    onDaysControlChange();
  });

  bindToggleGroup('dayCountToggle', val => {
    if (val === activeCount) return;
    activeCount = val;
    uiPrefs.dayListCount = val;
    syncToggleGroup('dayCountToggle', val);
    saveUiPrefs(uiPrefs);
    onDaysControlChange();
  });
}
