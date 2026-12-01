import { getSpeedColor } from '../utils/colors.js';
import { formatDayKey, formatTimeHM } from '../utils/format.js';

let chartInstance = null;
let hoverMarker = null;

function clearHoverMarker(map) {
  if (hoverMarker && map) {
    map.removeLayer(hoverMarker);
  }
  hoverMarker = null;
}

export function destroyChart(map) {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
  clearHoverMarker(map);
}

export function isGraphOpen() {
  return document.getElementById('graphContainer').classList.contains('open');
}

export function getSelectedGraphDay() {
  return document.getElementById('graphDaySelect').value;
}

export function populateGraphDayDropdown(dayKeys) {
  const select = document.getElementById('graphDaySelect');
  const prevVal = select.value;
  select.innerHTML = '<option value="">-- Vyberte den k analýze --</option>';

  for (let i = 0; i < dayKeys.length; i++) {
    const key = dayKeys[i];
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = formatDayKey(key);
    select.appendChild(opt);
  }

  if (prevVal && dayKeys.includes(prevVal)) {
    select.value = prevVal;
  }
}

export function drawSpeedChart(dayKey, graphDataMap, map) {
  destroyChart(map);
  const gd = graphDataMap[dayKey];
  if (!gd || gd.speeds.length === 0) return;

  const ctx = document.getElementById('speedChart').getContext('2d');
  const useGradient = document.getElementById('graphColorToggle').checked;

  const dataset = {
    label: 'Rychlost (km/h)',
    data: gd.speeds,
    fill: true,
    pointRadius: 0,
    pointHoverRadius: 6,
    tension: 0.1
  };

  if (useGradient) {
    dataset.backgroundColor = 'rgba(0, 0, 0, 0.04)';
    dataset.borderWidth = 3;
    dataset.segment = {
      borderColor: segCtx => (segCtx.p1 && segCtx.p1.parsed ? getSpeedColor(segCtx.p1.parsed.y) : '#ff0000')
    };
  } else {
    dataset.backgroundColor = 'rgba(220, 53, 69, 0.1)';
    dataset.borderColor = '#dc3545';
    dataset.borderWidth = 2;
  }

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: { datasets: [dataset] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: !useGradient,
      plugins: {
        tooltip: {
          callbacks: {
            title(context) {
              return formatTimeHM(context[0].parsed.x);
            }
          }
        }
      },
      onHover(e, activeElements) {
        if (activeElements.length > 0) {
          const latlng = gd.latlngs[activeElements[0].index];
          if (!latlng) return;
          if (hoverMarker) {
            hoverMarker.setLatLng(latlng);
          } else {
            hoverMarker = L.circleMarker(latlng, {
              radius: 8,
              fillColor: '#007bff',
              color: '#fff',
              weight: 2,
              fillOpacity: 1
            }).addTo(map);
          }
          map.panTo(latlng, { animate: false });
        } else {
          clearHoverMarker(map);
        }
      },
      scales: {
        x: {
          type: 'linear',
          display: true,
          title: { display: true, text: 'Čas' },
          ticks: {
            maxTicksLimit: 15,
            callback(value) {
              return formatTimeHM(value);
            }
          }
        },
        y: {
          display: true,
          title: { display: true, text: 'Rychlost (km/h)' },
          beginAtZero: true
        }
      }
    }
  });
}

export function initSpeedChartControls(map, { onGraphDayChange, onGraphRedraw, onGraphToggle }) {
  const container = document.getElementById('graphContainer');
  const toggleBtn = document.getElementById('graphToggleBtn');
  const daySelect = document.getElementById('graphDaySelect');
  const colorToggle = document.getElementById('graphColorToggle');
  const canvas = document.getElementById('speedChart');

  toggleBtn.addEventListener('click', () => {
    const opening = !container.classList.contains('open');
    container.classList.toggle('open', opening);
    toggleBtn.textContent = opening ? 'Zavřít rychlostní graf' : 'Zobrazit rychlostní graf';
    if (!opening) {
      destroyChart(map);
    }
    setTimeout(() => {
      if (map) map.invalidateSize();
      if (onGraphToggle) onGraphToggle(opening);
    }, 50);
  });

  daySelect.addEventListener('change', () => {
    onGraphDayChange(daySelect.value);
  });

  colorToggle.addEventListener('change', () => {
    onGraphRedraw();
  });

  canvas.addEventListener('mouseout', () => {
    clearHoverMarker(map);
  });
}
