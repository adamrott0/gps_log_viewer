import { BASE_MAPS, getActiveDisplay } from '../config.js';
import { saveDisplay } from '../data/settingsStore.js';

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

function writeDisplayToInputs(display) {
  document.getElementById('baseMapSelect').value = display.baseMap;
  document.getElementById('dropoutMode').value = display.dropoutMode;

  const btns = document.querySelectorAll('#renderModeToggle .mode-btn');
  for (let i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', btns[i].dataset.mode === display.renderMode);
  }

  const active = getActiveDisplay(display);
  document.getElementById('colorMode').value = active.colorMode;
  document.getElementById('baseColor').value = active.baseColor;
  document.getElementById('lineWeight').value = active.lineWeight;
  document.getElementById('lineWeightVal').textContent = String(active.lineWeight);
  document.getElementById('lineOpacity').value = active.lineOpacity;
  document.getElementById('lineOpacityVal').textContent = String(active.lineOpacity);
  document.getElementById('physicalWidthToggle').checked = Boolean(active.physicalWidth);
  document.getElementById('physicalWidthMeters').value = active.physicalWidthMeters;
}

export function syncDisplayUiState(display) {
  const active = getActiveDisplay(display);
  const isFog = active.renderMode === 'fog';
  const isSolid = active.colorMode === 'solid';
  const isPhysical = active.physicalWidth;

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

  colorModeRow.classList.toggle('hidden', isFog);

  baseColorLabel.textContent = isFog ? 'Fog color:' : 'Line color:';
  const colorEditable = isFog || isSolid;
  baseColorInput.disabled = !colorEditable;
  baseColorRow.classList.toggle('disabled-row', !colorEditable);

  weightInput.disabled = isPhysical;
  weightRow.classList.toggle('disabled-row', isPhysical);
  physicalWidthRow.classList.toggle('hidden', !isPhysical);

  opacityLabel.textContent = isFog ? 'Fog opacity (%):' : 'Opacity (%):';

  // fog mode ignores dropouts
  dropoutSelect.disabled = isFog;
  dropoutRow.classList.toggle('disabled-row', isFog);
}

export function syncDisplayControls(display) {
  writeDisplayToInputs(display);
  syncDisplayUiState(display);
}

export function initDisplayControls(display, { onBaseMapChange, onDisplayChange }) {
  const baseMapSelect = document.getElementById('baseMapSelect');
  populateBaseMaps(baseMapSelect, display.baseMap);

  function currentMode() {
    if (!display.modes[display.renderMode]) {
      display.renderMode = 'track';
    }
    return display.modes[display.renderMode];
  }

  baseMapSelect.addEventListener('change', e => {
    display.baseMap = e.target.value;
    saveDisplay(display);
    onBaseMapChange(display.baseMap);
  });

  const modeButtons = document.querySelectorAll('#renderModeToggle .mode-btn');
  for (let i = 0; i < modeButtons.length; i++) {
    modeButtons[i].addEventListener('click', e => {
      const mode = e.currentTarget.dataset.mode;
      if (!mode || mode === display.renderMode) return;
      display.renderMode = mode;
      saveDisplay(display);
      writeDisplayToInputs(display);
      syncDisplayUiState(display);
      onDisplayChange(true);
    });
  }

  document.getElementById('colorMode').addEventListener('change', e => {
    currentMode().colorMode = e.target.value;
    saveDisplay(display);
    syncDisplayUiState(display);
    onDisplayChange();
  });

  document.getElementById('baseColor').addEventListener('input', e => {
    currentMode().baseColor = e.target.value;
    saveDisplay(display);
    onDisplayChange();
  });

  document.getElementById('lineWeight').addEventListener('input', e => {
    const val = parseInt(e.target.value, 10) || 4;
    currentMode().lineWeight = val;
    document.getElementById('lineWeightVal').textContent = String(val);
    saveDisplay(display);
    onDisplayChange();
  });

  document.getElementById('lineOpacity').addEventListener('input', e => {
    const val = parseInt(e.target.value, 10) || 100;
    currentMode().lineOpacity = val;
    document.getElementById('lineOpacityVal').textContent = String(val);
    saveDisplay(display);
    onDisplayChange();
  });

  document.getElementById('physicalWidthToggle').addEventListener('change', e => {
    currentMode().physicalWidth = e.target.checked;
    saveDisplay(display);
    syncDisplayUiState(display);
    onDisplayChange();
  });

  document.getElementById('physicalWidthMeters').addEventListener('input', e => {
    currentMode().physicalWidthMeters = Math.max(1, parseFloat(e.target.value) || 10);
    saveDisplay(display);
    onDisplayChange();
  });

  document.getElementById('dropoutMode').addEventListener('change', e => {
    display.dropoutMode = e.target.value;
    saveDisplay(display);
    onDisplayChange();
  });

  writeDisplayToInputs(display);
  syncDisplayUiState(display);
}
