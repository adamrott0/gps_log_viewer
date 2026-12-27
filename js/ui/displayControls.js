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

let lastHasFromFilter = false;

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

  const fogMode = display.modes && display.modes.fog ? display.modes.fog : active;
  document.getElementById('exploredStyle').value = fogMode.exploredStyle || 'clear';
  document.getElementById('highlightColor').value = fogMode.highlightColor || '#ff6b00';
  const tintVal = fogMode.tintOpacity !== undefined ? fogMode.tintOpacity : 35;
  document.getElementById('tintOpacity').value = tintVal;
  document.getElementById('tintOpacityVal').textContent = String(tintVal);
}

export function syncDisplayUiState(display) {
  const active = getActiveDisplay(display);
  const isFog = active.renderMode === 'fog';
  const isSolid = active.colorMode === 'solid';
  const isPhysical = active.physicalWidth;
  const exploredStyle = active.exploredStyle || 'clear';
  const isHighlightNew = isFog && exploredStyle === 'highlightNew';
  const showTintOpacity = isFog && (exploredStyle === 'time' || exploredStyle === 'highlightNew');

  const colorModeRow = document.getElementById('colorModeRow');
  const exploredStyleRow = document.getElementById('exploredStyleRow');
  const exploredHighlightHint = document.getElementById('exploredHighlightHint');
  const baseColorRow = document.getElementById('baseColorRow');
  const baseColorLabel = document.getElementById('baseColorLabel');
  const baseColorInput = document.getElementById('baseColor');
  const highlightColorRow = document.getElementById('highlightColorRow');
  const weightRow = document.getElementById('weightRow');
  const weightInput = document.getElementById('lineWeight');
  const opacityLabel = document.getElementById('lineOpacityLabel');
  const tintOpacityRow = document.getElementById('tintOpacityRow');
  const physicalWidthRow = document.getElementById('physicalWidthRow');
  const dropoutRow = document.getElementById('dropoutRow');
  const dropoutSelect = document.getElementById('dropoutMode');

  colorModeRow.classList.toggle('hidden', isFog);
  exploredStyleRow.classList.toggle('hidden', !isFog);
  exploredHighlightHint.classList.toggle('hidden', !isHighlightNew || lastHasFromFilter);
  highlightColorRow.classList.toggle('hidden', !isHighlightNew);
  tintOpacityRow.classList.toggle('hidden', !showTintOpacity);

  baseColorLabel.textContent = isFog ? 'Cover color:' : 'Line color:';
  const colorEditable = isFog || isSolid;
  baseColorInput.disabled = !colorEditable;
  baseColorRow.classList.toggle('disabled-row', !colorEditable);

  weightInput.disabled = isPhysical;
  weightRow.classList.toggle('disabled-row', isPhysical);
  physicalWidthRow.classList.toggle('hidden', !isPhysical);

  opacityLabel.textContent = isFog ? 'Cover opacity (%):' : 'Opacity (%):';

  // fog mode ignores dropouts
  dropoutSelect.disabled = isFog;
  dropoutRow.classList.toggle('disabled-row', isFog);
}

export function syncExploredFilterHint(display, hasFromFilter) {
  lastHasFromFilter = Boolean(hasFromFilter);
  syncDisplayUiState(display);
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

  let saveTimer = null;
  let liveRafId = 0;

  function flushSaveDisplay() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveDisplay(display);
  }

  function scheduleSaveDisplay() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveDisplay(display);
    }, 150);
  }

  function scheduleLiveDisplayChange() {
    scheduleSaveDisplay();
    if (liveRafId) return;
    liveRafId = requestAnimationFrame(() => {
      liveRafId = 0;
      onDisplayChange(false);
    });
  }

  function commitLiveDisplayControl() {
    if (liveRafId) {
      cancelAnimationFrame(liveRafId);
      liveRafId = 0;
      onDisplayChange(false);
    }
    flushSaveDisplay();
  }

  function cancelLiveRaf() {
    if (liveRafId) {
      cancelAnimationFrame(liveRafId);
      liveRafId = 0;
    }
  }

  baseMapSelect.addEventListener('change', e => {
    display.baseMap = e.target.value;
    flushSaveDisplay();
    onBaseMapChange(display.baseMap);
  });

  const modeButtons = document.querySelectorAll('#renderModeToggle .mode-btn');
  for (let i = 0; i < modeButtons.length; i++) {
    modeButtons[i].addEventListener('click', e => {
      const mode = e.currentTarget.dataset.mode;
      if (!mode || mode === display.renderMode) return;
      cancelLiveRaf();
      display.renderMode = mode;
      flushSaveDisplay();
      writeDisplayToInputs(display);
      syncDisplayUiState(display);
      onDisplayChange(true);
    });
  }

  document.getElementById('colorMode').addEventListener('change', e => {
    cancelLiveRaf();
    currentMode().colorMode = e.target.value;
    flushSaveDisplay();
    syncDisplayUiState(display);
    onDisplayChange(false);
  });

  document.getElementById('exploredStyle').addEventListener('change', e => {
    cancelLiveRaf();
    display.modes.fog.exploredStyle = e.target.value;
    flushSaveDisplay();
    syncDisplayUiState(display);
    onDisplayChange(false);
  });

  const baseColorInput = document.getElementById('baseColor');
  baseColorInput.addEventListener('input', e => {
    currentMode().baseColor = e.target.value;
    scheduleLiveDisplayChange();
  });
  baseColorInput.addEventListener('change', commitLiveDisplayControl);

  const highlightColorInput = document.getElementById('highlightColor');
  highlightColorInput.addEventListener('input', e => {
    display.modes.fog.highlightColor = e.target.value;
    scheduleLiveDisplayChange();
  });
  highlightColorInput.addEventListener('change', commitLiveDisplayControl);

  const lineWeightInput = document.getElementById('lineWeight');
  lineWeightInput.addEventListener('input', e => {
    const val = parseInt(e.target.value, 10) || 4;
    currentMode().lineWeight = val;
    document.getElementById('lineWeightVal').textContent = String(val);
    scheduleLiveDisplayChange();
  });
  lineWeightInput.addEventListener('change', commitLiveDisplayControl);

  const lineOpacityInput = document.getElementById('lineOpacity');
  lineOpacityInput.addEventListener('input', e => {
    const val = parseInt(e.target.value, 10) || 100;
    currentMode().lineOpacity = val;
    document.getElementById('lineOpacityVal').textContent = String(val);
    scheduleLiveDisplayChange();
  });
  lineOpacityInput.addEventListener('change', commitLiveDisplayControl);

  const tintOpacityInput = document.getElementById('tintOpacity');
  tintOpacityInput.addEventListener('input', e => {
    const val = parseInt(e.target.value, 10) || 35;
    display.modes.fog.tintOpacity = val;
    document.getElementById('tintOpacityVal').textContent = String(val);
    scheduleLiveDisplayChange();
  });
  tintOpacityInput.addEventListener('change', commitLiveDisplayControl);

  document.getElementById('physicalWidthToggle').addEventListener('change', e => {
    cancelLiveRaf();
    currentMode().physicalWidth = e.target.checked;
    flushSaveDisplay();
    syncDisplayUiState(display);
    onDisplayChange(false);
  });

  const physicalWidthMetersInput = document.getElementById('physicalWidthMeters');
  physicalWidthMetersInput.addEventListener('input', e => {
    currentMode().physicalWidthMeters = Math.max(1, parseFloat(e.target.value) || 10);
    scheduleLiveDisplayChange();
  });
  physicalWidthMetersInput.addEventListener('change', commitLiveDisplayControl);

  document.getElementById('dropoutMode').addEventListener('change', e => {
    cancelLiveRaf();
    display.dropoutMode = e.target.value;
    flushSaveDisplay();
    onDisplayChange(false);
  });

  writeDisplayToInputs(display);
  syncDisplayUiState(display);
}
