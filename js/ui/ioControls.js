import {
  saveParams,
  savePois,
  saveCleaningOptions,
  saveDisplay,
  saveUiPrefs,
  buildConfigExport,
  parseConfigImport
} from '../data/settingsStore.js';
import { parseCsvFile } from '../data/loader.js';
import { saveLastCsv } from '../data/storage.js';
import { downloadJson } from '../data/exporter.js';
import { setBaseMap, renderPoiCircles } from '../map/mapManager.js';
import { syncDisplayControls } from './displayControls.js';
import { syncParamsInputs } from './paramsControls.js';
import { syncPoiPanel } from './poiPanel.js';
import { syncDaysListControls } from './statsPanel.js';
import { syncAnimationControls } from './animControls.js';

export function initCsvControls({ onLoadPoints, onClearData }) {
  const input = document.getElementById('csvFileInput');
  const clearBtn = document.getElementById('clearCsvBtn');

  input.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const { points, text, name } = await parseCsvFile(file);
      onLoadPoints(points, name, { shouldFitBounds: true });
      saveLastCsv(name, text).catch(() => {});
    } catch (err) {
      alert(`Failed to read CSV: ${err.message || err}`);
    }
  });

  clearBtn.addEventListener('click', onClearData);
}

export function initConfigBackupControls(state, poiCallbacks, { onBeforeImport, onAfterImport } = {}) {
  const exportBtn = document.getElementById('exportConfigBtn');
  const importBtn = document.getElementById('importConfigBtn');
  const importInput = document.getElementById('importConfigInput');

  exportBtn.addEventListener('click', () => {
    downloadJson(buildConfigExport(state), 'adikuv-mega-viewer-config.json');
  });

  importBtn.addEventListener('click', () => {
    importInput.click();
  });

  importInput.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      if (onBeforeImport) onBeforeImport();
      const text = await file.text();
      const imported = parseConfigImport(text, state);

      // assign in-place so ui module closures stay linked to state sub-objects
      Object.assign(state.params, imported.params);
      Object.assign(state.cleaningOptions, imported.cleaningOptions);
      Object.assign(state.display, imported.display);
      Object.assign(state.uiPrefs, imported.uiPrefs);
      state.pois = imported.pois;

      saveParams(state.params);
      saveCleaningOptions(state.cleaningOptions);
      saveDisplay(state.display);
      saveUiPrefs(state.uiPrefs);
      savePois(state.pois);

      syncParamsInputs(state);
      syncDisplayControls(state.display);
      syncPoiPanel(state, poiCallbacks);
      syncDaysListControls(state.uiPrefs);
      syncAnimationControls(state.uiPrefs, state.filteredPoints);

      setBaseMap(state.display.baseMap);
      renderPoiCircles(state.pois, state.uiPrefs.showPoiCircles);

      if (onAfterImport) onAfterImport();

      alert('Settings imported.');
    } catch (err) {
      alert(`Failed to import JSON: ${err.message || err}`);
    } finally {
      importInput.value = '';
    }
  });
}
