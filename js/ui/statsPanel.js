import { formatDayKey } from '../utils/format.js';

export function renderStatsPanel(movementStats, pointCount, waypointCount, poiStats) {
  document.getElementById('statsSection').classList.remove('hidden');

  document.getElementById('totalDistance').textContent = movementStats.totalDist.toFixed(2);
  document.getElementById('distIdle').textContent = movementStats.distIdle.toFixed(1);
  document.getElementById('timeIdle').textContent = movementStats.timeIdle.toFixed(1);
  document.getElementById('distWalk').textContent = movementStats.distWalk.toFixed(1);
  document.getElementById('timeWalk').textContent = movementStats.timeWalk.toFixed(1);
  document.getElementById('distBike').textContent = movementStats.distBike.toFixed(1);
  document.getElementById('timeBike').textContent = movementStats.timeBike.toFixed(1);
  document.getElementById('distCar').textContent = movementStats.distCar.toFixed(1);
  document.getElementById('timeCar').textContent = movementStats.timeCar.toFixed(1);

  document.getElementById('pointCount').textContent = String(pointCount);
  document.getElementById('waypointCount').textContent = String(waypointCount);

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
    nameSpan.style.minWidth = '64px';
    nameSpan.textContent = p.name;

    const valSpan = document.createElement('span');
    valSpan.textContent = `${p.visits}× (${p.hours.toFixed(1)} h)`;

    row.appendChild(nameSpan);
    row.appendChild(valSpan);
    poiListEl.appendChild(row);
  }
}

export function renderDaysList(dailySummary, onSelectDay) {
  const container = document.getElementById('daysListContainer');
  const entries = Object.values(dailySummary);

  if (entries.length === 0) {
    container.innerHTML = '<i>Zatím žádná data</i>';
    return;
  }

  const sortMode = document.getElementById('dayListSort').value;
  if (sortMode === 'dist') {
    entries.sort((a, b) => b.distance - a.distance);
  } else {
    entries.sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  }

  const countMode = document.getElementById('dayListCount').value;
  const visible = countMode === '10' ? entries.slice(0, 10) : entries;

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
    const distStrong = document.createElement('strong');
    distStrong.textContent = `${item.distance.toFixed(1)} km `;
    const avgSpan = document.createElement('span');
    avgSpan.className = 'day-avg';
    avgSpan.textContent = `(${avg} km/h)`;
    right.appendChild(distStrong);
    right.appendChild(avgSpan);

    div.appendChild(left);
    div.appendChild(right);
    container.appendChild(div);
  }
}

export function initDaysListControls(onDaysControlChange) {
  document.getElementById('dayListCount').addEventListener('change', onDaysControlChange);
  document.getElementById('dayListSort').addEventListener('change', onDaysControlChange);
}
