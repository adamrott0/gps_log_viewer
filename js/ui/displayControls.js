import { BASE_MAPS, RENDER_PRESETS } from '../config.js';

function populateBaseMaps(selectEl, activeKey) {
  selectEl.innerHTML = '';
  const entries = Object.entries(BASE_MAPS);
  for (let i = 0; i < entries.length; i++) {
    const [key, cfg] = entries[i];
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = cfg.name;
    selectEl.appendChild(opt);
  }
  selectEl.value = activeKey;
}

export function syncDisplayUiState(display) {
  const isFog = display.renderMode === 'fog';
  const isSolid = display.colorMode === 'solid';
  const isPhysical = display.physicalWidth;

  const colorModeRow = document.getElementById('colorModeRow');
  const baseColorRow = document.getElementById('baseColorRow');
  const baseColorLabel = document.getElementById('baseColorLabel');
  const baseColorInput = document.getElementById('baseColor');
  const weightRow = document.getElementById('weightRow');
  const weightInput = document.getElementById('lineWeight');
  const opacityLabel = document.getElementById('lineOpacityLabel');
  const physicalWidthRow = document.getElementById('physicalWidthRow');
  const dropoutRow = document.getElementById('dropoutRow');
  const dropoutSelect = document.getElementById('dropoutMode');
  const waypointsRow = document.getElementById('waypointsToggleRow');
  const waypointsInput = document.getElementById('showWaypoints');

  colorModeRow.classList.toggle('hidden', isFog);

  baseColorLabel.textContent = isFog ? 'Barva tmy:' : 'Barva čáry:';
  const colorEditable = isFog || isSolid;
  baseColorInput.disabled = !colorEditable;
  baseColorRow.classList.toggle('disabled-row', !colorEditable);

  weightInput.disabled = isPhysical;
  weightRow.classList.toggle('disabled-row', isPhysical);
  physicalWidthRow.classList.toggle('hidden', !isPhysical);

  opacityLabel.textContent = isFog ? 'Průhlednost mlhy (%):' : 'Průhlednost (%):';

  // fog mode ignores dropouts and waypoints
  dropoutSelect.disabled = isFog;
  dropoutRow.classList.toggle('disabled-row', isFog);
  waypointsInput.disabled = isFog;
  waypointsRow.classList.toggle('disabled-row', isFog);
}

function applyRenderPreset(display, newMode) {
  const prevMode = display.renderMode;
  if (prevMode === 'fog') {
    display.fogColor = display.baseColor;
  } else {
    display.trackColor = display.baseColor;
  }

  display.renderMode = newMode;
  const preset = RENDER_PRESETS[newMode];
  if (preset) {
    display.lineWeight = preset.weight;
    display.lineOpacity = preset.opacity;
  }

  if (newMode === 'fog') {
    display.baseColor = display.fogColor || '#000000';
  } else {
    display.baseColor = display.trackColor || '#ff0000';
  }

  document.getElementById('baseColor').value = display.baseColor;
  document.getElementById('lineWeight').value = display.lineWeight;
  document.getElementById('lineWeightVal').textContent = String(display.lineWeight);
  document.getElementById('lineOpacity').value = display.lineOpacity;
  document.getElementById('lineOpacityVal').textContent = String(display.lineOpacity);
}

export function initDisplayControls(display, { onBaseMapChange, onDisplayChange }) {
  const baseMapSelect = document.getElementById('baseMapSelect');
  populateBaseMaps(baseMapSelect, display.baseMap);

  baseMapSelect.addEventListener('change', e => {
    display.baseMap = e.target.value;
    onBaseMapChange(display.baseMap);
  });

  document.getElementById('renderMode').addEventListener('change', e => {
    applyRenderPreset(display, e.target.value);
    syncDisplayUiState(display);
    onDisplayChange(true);
  });

  document.getElementById('colorMode').addEventListener('change', e => {
    display.colorMode = e.target.value;
    syncDisplayUiState(display);
    onDisplayChange();
  });

  document.getElementById('baseColor').addEventListener('input', e => {
    display.baseColor = e.target.value;
    if (display.renderMode === 'fog') {
      display.fogColor = display.baseColor;
    } else {
      display.trackColor = display.baseColor;
    }
    onDisplayChange();
  });

  document.getElementById('lineWeight').addEventListener('input', e => {
    display.lineWeight = parseInt(e.target.value, 10) || 4;
    document.getElementById('lineWeightVal').textContent = String(display.lineWeight);
    onDisplayChange();
  });

  document.getElementById('lineOpacity').addEventListener('input', e => {
    display.lineOpacity = parseInt(e.target.value, 10) || 100;
    document.getElementById('lineOpacityVal').textContent = String(display.lineOpacity);
    onDisplayChange();
  });

  document.getElementById('physicalWidthToggle').addEventListener('change', e => {
    display.physicalWidth = e.target.checked;
    syncDisplayUiState(display);
    onDisplayChange();
  });

  document.getElementById('physicalWidthMeters').addEventListener('input', e => {
    display.physicalWidthMeters = Math.max(1, parseFloat(e.target.value) || 10);
    onDisplayChange();
  });

  document.getElementById('dropoutMode').addEventListener('change', e => {
    display.dropoutMode = e.target.value;
    onDisplayChange();
  });

  document.getElementById('showWaypoints').addEventListener('change', e => {
    display.showWaypoints = e.target.checked;
    onDisplayChange();
  });

  syncDisplayUiState(display);
}
