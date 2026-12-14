import { DEFAULT_PARAMS, DEFAULT_CLEANING_OPTIONS } from '../config.js';
import { saveParams, saveCleaningOptions } from '../data/settingsStore.js';

const PARAM_BINDINGS = [
  { id: 'paramJumpSpeed', key: 'jumpMaxSpeedKmh', min: 1 },
  { id: 'paramJumpReturnDist', key: 'jumpReturnMaxDistKm', min: 0.05 },
  { id: 'paramJumpBurst', key: 'jumpMaxBurst', min: 1, integer: true },
  { id: 'paramNoiseRadius', key: 'noiseRadiusM', min: 1 },
  { id: 'paramNoiseTime', key: 'noiseMinTimeMin', min: 0.1 },
  { id: 'paramDropoutTime', key: 'dropoutMinTimeMin', min: 0.1 },
  { id: 'paramDropoutDist', key: 'dropoutMinDistM', min: 1 },
  { id: 'paramDropoutMaxDist', key: 'dropoutMaxDistM', min: 0 },
  { id: 'paramPoiGrace', key: 'poiGracePeriodMin', min: 0.1 }
];

export function syncParamsInputs(state) {
  document.getElementById('cleanJumps').checked = Boolean(state.cleaningOptions.cleanJumps);
  document.getElementById('cleanNoise').checked = Boolean(state.cleaningOptions.cleanNoise);
  for (let i = 0; i < PARAM_BINDINGS.length; i++) {
    const b = PARAM_BINDINGS[i];
    document.getElementById(b.id).value = state.params[b.key];
  }
}

export function renderDebugInfo(stats) {
  const el = document.getElementById('debugInfo');
  el.textContent =
    `Cleaned | Jumps: -${stats.jumpsRemoved} | ` +
    `Noise: -${stats.noiseRemoved} (${stats.noiseClusters} clusters) | ` +
    `Dropouts: ${stats.dropouts}`;
}

export function initParamsControls(state, { onCleaningChange }) {
  syncParamsInputs(state);

  const cleanJumpsEl = document.getElementById('cleanJumps');
  const cleanNoiseEl = document.getElementById('cleanNoise');

  document.getElementById('applyParamsBtn').addEventListener('click', () => {
    state.cleaningOptions.cleanJumps = cleanJumpsEl.checked;
    state.cleaningOptions.cleanNoise = cleanNoiseEl.checked;

    for (let i = 0; i < PARAM_BINDINGS.length; i++) {
      const b = PARAM_BINDINGS[i];
      const inputEl = document.getElementById(b.id);
      const raw = parseFloat(inputEl.value);
      if (Number.isNaN(raw) || raw < b.min) {
        inputEl.value = state.params[b.key];
      } else {
        state.params[b.key] = b.integer ? Math.round(raw) : raw;
        inputEl.value = state.params[b.key];
      }
    }

    saveParams(state.params);
    saveCleaningOptions(state.cleaningOptions);
    onCleaningChange();
  });

  document.getElementById('resetParamsBtn').addEventListener('click', () => {
    state.params = { ...DEFAULT_PARAMS };
    state.cleaningOptions = { ...DEFAULT_CLEANING_OPTIONS };
    saveParams(state.params);
    saveCleaningOptions(state.cleaningOptions);
    syncParamsInputs(state);
    onCleaningChange();
  });
}
