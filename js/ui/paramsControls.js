import { DEFAULT_PARAMS, saveParams, saveCleaningOptions } from '../config.js';

const PARAM_BINDINGS = [
  { id: 'paramJumpSpeed', key: 'jumpMaxSpeedKmh', min: 1 },
  { id: 'paramJumpReturnDist', key: 'jumpReturnMaxDistKm', min: 0.05 },
  { id: 'paramJumpBurst', key: 'jumpMaxBurst', min: 1, integer: true },
  { id: 'paramNoiseRadius', key: 'noiseRadiusM', min: 1 },
  { id: 'paramNoiseTime', key: 'noiseMinTimeMin', min: 0.1 },
  { id: 'paramDropoutTime', key: 'dropoutMinTimeMin', min: 0.1 },
  { id: 'paramDropoutDist', key: 'dropoutMinDistM', min: 1 },
  { id: 'paramPoiGrace', key: 'poiGracePeriodMin', min: 0.1 }
];

function writeParamsToInputs(params) {
  for (let i = 0; i < PARAM_BINDINGS.length; i++) {
    const b = PARAM_BINDINGS[i];
    document.getElementById(b.id).value = params[b.key];
  }
}

export function renderDebugInfo(stats) {
  const el = document.getElementById('debugInfo');
  el.textContent =
    `Fáze 1 OK | Úlety: -${stats.jumpsRemoved} | ` +
    `Šum: -${stats.noiseRemoved} (${stats.noiseClusters} shluků) | ` +
    `Výpadky: ${stats.dropouts}`;
}

export function initParamsControls(state, { onCleaningChange }) {
  writeParamsToInputs(state.params);

  const cleanJumpsEl = document.getElementById('cleanJumps');
  const cleanNoiseEl = document.getElementById('cleanNoise');
  cleanJumpsEl.checked = state.cleaningOptions.cleanJumps;
  cleanNoiseEl.checked = state.cleaningOptions.cleanNoise;

  cleanJumpsEl.addEventListener('change', e => {
    state.cleaningOptions.cleanJumps = e.target.checked;
    saveCleaningOptions(state.cleaningOptions);
    onCleaningChange();
  });

  cleanNoiseEl.addEventListener('change', e => {
    state.cleaningOptions.cleanNoise = e.target.checked;
    saveCleaningOptions(state.cleaningOptions);
    onCleaningChange();
  });

  for (let i = 0; i < PARAM_BINDINGS.length; i++) {
    const b = PARAM_BINDINGS[i];
    document.getElementById(b.id).addEventListener('change', e => {
      const raw = parseFloat(e.target.value);
      if (Number.isNaN(raw) || raw < b.min) {
        e.target.value = state.params[b.key];
        return;
      }
      state.params[b.key] = b.integer ? Math.round(raw) : raw;
      e.target.value = state.params[b.key];
      saveParams(state.params);
      onCleaningChange();
    });
  }

  document.getElementById('resetParamsBtn').addEventListener('click', () => {
    state.params = { ...DEFAULT_PARAMS };
    saveParams(state.params);
    writeParamsToInputs(state.params);
    onCleaningChange();
  });
}
