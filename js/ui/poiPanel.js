import { savePois, saveUiPrefs } from '../config.js';
import { startPoiPicker, stopPoiPicker } from '../map/mapManager.js';

let editingPoiId = null;

function createPoiId() {
  return `poi_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

function resetForm() {
  editingPoiId = null;
  document.getElementById('poiName').value = '';
  document.getElementById('poiLat').value = '';
  document.getElementById('poiLon').value = '';
  document.getElementById('poiRadius').value = '50';
  document.getElementById('poiSaveBtn').textContent = 'Přidat místo';
  document.getElementById('poiCancelEditBtn').classList.add('hidden');
}

function populateFormForEdit(poi) {
  editingPoiId = poi.id;
  document.getElementById('poiName').value = poi.name;
  document.getElementById('poiLat').value = poi.lat;
  document.getElementById('poiLon').value = poi.lon;
  document.getElementById('poiRadius').value = poi.radius;
  document.getElementById('poiSaveBtn').textContent = 'Uložit';
  document.getElementById('poiCancelEditBtn').classList.remove('hidden');
}

export function renderPoiList(state, callbacks) {
  const container = document.getElementById('poiList');
  container.innerHTML = '';

  for (let i = 0; i < state.pois.length; i++) {
    const poi = state.pois[i];
    const item = document.createElement('div');
    item.className = 'poi-item';

    const info = document.createElement('div');
    info.className = 'poi-item-info';
    if (callbacks && callbacks.onFocusPoi) {
      info.addEventListener('click', () => callbacks.onFocusPoi(poi));
    }

    const title = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = poi.name;
    title.appendChild(strong);
    title.appendChild(document.createTextNode(` (${poi.radius} m)`));

    const coords = document.createElement('div');
    coords.className = 'poi-item-coords';
    coords.textContent = `${poi.lat.toFixed(5)}, ${poi.lon.toFixed(5)}`;

    info.appendChild(title);
    info.appendChild(coords);

    const actions = document.createElement('div');
    actions.className = 'poi-item-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-sm';
    editBtn.textContent = 'Upravit';
    editBtn.addEventListener('click', () => populateFormForEdit(poi));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-sm btn-danger-outline';
    delBtn.textContent = '×';
    delBtn.title = 'Smazat';
    delBtn.addEventListener('click', () => {
      state.pois = state.pois.filter(p => p.id !== poi.id);
      if (editingPoiId === poi.id) resetForm();
      savePois(state.pois);
      renderPoiList(state, callbacks);
      if (callbacks && callbacks.onPoisChange) callbacks.onPoisChange();
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    item.appendChild(info);
    item.appendChild(actions);
    container.appendChild(item);
  }
}

export function syncPoiPanel(state, callbacks) {
  document.getElementById('showPoiCircles').checked = Boolean(state.uiPrefs.showPoiCircles);
  renderPoiList(state, callbacks);
}

export function initPoiPanel(state, callbacks) {
  const showCirclesEl = document.getElementById('showPoiCircles');
  showCirclesEl.checked = Boolean(state.uiPrefs.showPoiCircles);

  showCirclesEl.addEventListener('change', () => {
    state.uiPrefs.showPoiCircles = showCirclesEl.checked;
    saveUiPrefs(state.uiPrefs);
    if (callbacks && callbacks.onToggleCircles) {
      callbacks.onToggleCircles(state.uiPrefs.showPoiCircles);
    }
  });

  renderPoiList(state, callbacks);

  const form = document.getElementById('poiForm');
  const pickBtn = document.getElementById('poiPickBtn');
  const cancelEditBtn = document.getElementById('poiCancelEditBtn');
  const cancelPickerBtn = document.getElementById('cancelPickerBtn');

  form.addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('poiName').value.trim();
    const lat = parseFloat(document.getElementById('poiLat').value);
    const lon = parseFloat(document.getElementById('poiLon').value);
    const radius = Math.max(5, parseFloat(document.getElementById('poiRadius').value) || 50);

    if (!name || Number.isNaN(lat) || Number.isNaN(lon)) return;

    if (editingPoiId) {
      state.pois = state.pois.map(p =>
        p.id === editingPoiId ? { ...p, name, lat, lon, radius } : p
      );
    } else {
      state.pois.push({ id: createPoiId(), name, lat, lon, radius });
    }

    savePois(state.pois);
    resetForm();
    renderPoiList(state, callbacks);
    if (callbacks && callbacks.onPoisChange) callbacks.onPoisChange();
  });

  cancelEditBtn.addEventListener('click', () => {
    resetForm();
  });

  pickBtn.addEventListener('click', () => {
    state.isPickingPoi = true;
    startPoiPicker(
      (lat, lon) => {
        state.isPickingPoi = false;
        document.getElementById('poiLat').value = lat;
        document.getElementById('poiLon').value = lon;
      },
      () => {
        state.isPickingPoi = false;
      }
    );
  });

  cancelPickerBtn.addEventListener('click', () => {
    stopPoiPicker(true);
  });
}
