import { state } from './state.js';
import {
  saveParams,
  savePois,
  saveCleaningOptions,
  saveDisplay,
  saveUiPrefs,
  buildConfigExport,
  parseConfigImport
} from './config.js';
import { parseCsvFile, parseCsvText } from './data/loader.js';
import { saveLastCsv, loadLastCsv, clearLastCsv } from './data/storage.js';
import { runCleaningPipeline, detectPoiVisits } from './data/cleaner.js';
import { downloadJson } from './data/exporter.js';
import {
  filterByDateRange,
  computeMovementStats,
  computePoiStats,
  computeDailySummary,
  getSortedDayKeys,
  getAdjacentDayKey,
  computePresetDateRange
} from './data/filter.js';
import {
  initMap,
  setBaseMap,
  fitMapToPoints,
  fitMapToDayBounds,
  renderPoiCircles,
  focusMapOnPoi
} from './map/mapManager.js';
import {
  analyzePointsForRender,
  renderMapLayers,
  clearRouteLayers,
  updateRoutePhysicalWeights
} from './map/routeRenderer.js';
import { setFogVisible, setFogSegments, syncFogCanvas } from './map/fogOfWar.js';
import {
  startAnimation,
  stopAnimation,
  updateAnimPhysicalWeights
} from './map/animator.js';
import { initLayoutControls } from './ui/layoutControls.js';
import {
  initFilterControls,
  getDateFilterRange,
  getRawDateInputValues,
  setDateRangeInputs,
  setFilterToDay,
  clearDateFilterInputs
} from './ui/filterControls.js';
import { initDisplayControls, syncDisplayControls } from './ui/displayControls.js';
import { initParamsControls, syncParamsInputs, renderDebugInfo } from './ui/paramsControls.js';
import { initPoiPanel, syncPoiPanel } from './ui/poiPanel.js';
import {
  renderStatsPanel,
  renderDaysList,
  initDaysListControls,
  syncDaysListControls
} from './ui/statsPanel.js';
import { initGpxModal } from './ui/gpxModal.js';

let map = null;

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function updateAnimButtonUi(running) {
  const btn = document.getElementById('animBtn');
  btn.textContent = running ? 'Zastavit animaci' : 'Spustit animaci';
  btn.classList.toggle('btn-danger', running);
  btn.classList.toggle('btn-primary', !running);
}

function updateAnimStatsUi() {
  const infoEl = document.getElementById('animInfo');
  const pts = state.filteredPoints.length;
  if (pts === 0) {
    infoEl.textContent = 'Rychlost: 0 bodů/s | 0 s na den';
    return;
  }

  const sec = Math.max(1, parseFloat(document.getElementById('animDuration').value) || 10);
  const ptsPerSec = (pts / sec).toFixed(0);
  let days = 0;
  if (pts > 1) {
    days = (state.filteredPoints[pts - 1].ts - state.filteredPoints[0].ts) / 86400000;
  }
  const secPerDay = days > 0 ? (sec / days).toFixed(2) : '0';
  infoEl.textContent = `Rychlost: ${ptsPerSec} bodů/s | ${secPerDay} s na den`;
}

function ensureAnimationStopped() {
  if (!state.isAnimating) return;
  stopAnimation(map, state, false);
  updateAnimButtonUi(false);
}

function handleDaySelect(dayKey) {
  if (!dayKey) return;
  ensureAnimationStopped();
  setFilterToDay(dayKey);
  runPhase2({ shouldFitBounds: false });
  if (state.dailySummary[dayKey]) {
    fitMapToDayBounds(state.dailySummary[dayKey]);
  }
}

function runPhase1({ shouldFitBounds = false } = {}) {
  if (state.rawPoints.length === 0) return;
  ensureAnimationStopped();

  const res = runCleaningPipeline(
    state.rawPoints,
    state.params,
    state.cleaningOptions,
    state.pois
  );

  state.postJumpPoints = res.postJumpPoints;
  state.cleanPoints = res.cleanPoints;
  state.poiLog = res.poiLog;
  state.phase1Stats = res.stats;
  state.dailySummary = computeDailySummary(state.cleanPoints);

  renderDebugInfo(state.phase1Stats);
  renderDaysList(state.dailySummary, handleDaySelect);
  runPhase2({ shouldFitBounds });
}

function runPoiOnlyRefresh() {
  if (state.postJumpPoints.length === 0) return;
  state.poiLog = detectPoiVisits(
    state.postJumpPoints,
    state.pois,
    state.params
  );
  const { fromTs, toTs } = getDateFilterRange();
  const movementStats = computeMovementStats(state.filteredPoints);
  const poiStats = computePoiStats(state.poiLog, state.pois, fromTs, toTs);
  renderStatsPanel(
    movementStats,
    state.filteredPoints.length,
    poiStats
  );
}

function runPhase2({ shouldFitBounds = false } = {}) {
  if (state.cleanPoints.length === 0) return;
  ensureAnimationStopped();

  const { fromTs, toTs } = getDateFilterRange();
  state.filteredPoints = filterByDateRange(state.cleanPoints, fromTs, toTs);
  updateAnimStatsUi();
  runPhase3({ shouldFitBounds });
}

function runPhase3({ shouldFitBounds = false } = {}) {
  if (state.isAnimating) return;

  const isFog = state.display.renderMode === 'fog';
  setFogVisible(isFog);

  if (state.filteredPoints.length === 0) {
    clearRouteLayers(map);
    setFogSegments([]);
    if (isFog) syncFogCanvas(map, state.display);
    const { fromTs, toTs } = getDateFilterRange();
    const movementStats = computeMovementStats([]);
    const poiStats = computePoiStats(state.poiLog, state.pois, fromTs, toTs);
    renderStatsPanel(movementStats, 0, poiStats);
    return;
  }

  const analysis = analyzePointsForRender(
    state.filteredPoints,
    state.display.dropoutMode
  );

  if (shouldFitBounds) {
    fitMapToPoints(state.filteredPoints);
  }

  renderMapLayers(
    map,
    analysis,
    state.display,
    state.dailySummary
  );

  setFogSegments(analysis.fogSegments);
  if (isFog) {
    syncFogCanvas(map, state.display);
  }

  const { fromTs, toTs } = getDateFilterRange();
  const movementStats = computeMovementStats(state.filteredPoints);
  const poiStats = computePoiStats(state.poiLog, state.pois, fromTs, toTs);
  renderStatsPanel(
    movementStats,
    state.filteredPoints.length,
    poiStats
  );
}

function loadPointsData(points, fileName, { shouldFitBounds = true } = {}) {
  ensureAnimationStopped();
  state.rawPoints = points;

  const savedRow = document.getElementById('savedCsvRow');
  const savedNameEl = document.getElementById('savedCsvName');
  savedNameEl.textContent = fileName;
  savedRow.classList.remove('hidden');

  if (points.length === 0) {
    state.postJumpPoints = [];
    state.cleanPoints = [];
    state.filteredPoints = [];
    state.poiLog = [];
    state.phase1Stats = { jumpsRemoved: 0, noiseRemoved: 0, noiseClusters: 0, dropouts: 0 };
    state.dailySummary = {};
    clearRouteLayers(map);
    setFogSegments([]);
    if (state.display.renderMode === 'fog') syncFogCanvas(map, state.display);
    document.getElementById('statsSection').classList.add('hidden');
    document.getElementById('daysListContainer').innerHTML = '<i>Zatím žádná data</i>';
    document.getElementById('debugInfo').innerHTML = '<i>Čekám na data...</i>';
    updateAnimStatsUi();
    return;
  }

  runPhase1({ shouldFitBounds });
}

function clearLoadedData() {
  ensureAnimationStopped();
  state.rawPoints = [];
  state.postJumpPoints = [];
  state.cleanPoints = [];
  state.filteredPoints = [];
  state.poiLog = [];
  state.phase1Stats = { jumpsRemoved: 0, noiseRemoved: 0, noiseClusters: 0, dropouts: 0 };
  state.dailySummary = {};

  document.getElementById('csvFileInput').value = '';
  document.getElementById('savedCsvRow').classList.add('hidden');
  document.getElementById('savedCsvName').textContent = '';

  clearDateFilterInputs();
  clearRouteLayers(map);
  setFogSegments([]);
  if (state.display.renderMode === 'fog') {
    syncFogCanvas(map, state.display);
  }

  document.getElementById('statsSection').classList.add('hidden');
  document.getElementById('daysListContainer').innerHTML = '<i>Zatím žádná data</i>';
  document.getElementById('debugInfo').innerHTML = '<i>Čekám na data...</i>';
  updateAnimStatsUi();
  clearLastCsv().catch(() => {});
}

function syncAnimationControls(uiPrefs) {
  const durationInput = document.getElementById('animDuration');
  const snakeCheckbox = document.getElementById('animFadingSnake');
  const snakeTimeRow = document.getElementById('snakeTimeRow');
  const snakeHoursInput = document.getElementById('animSnakeHours');
  const followCameraCb = document.getElementById('animFollowCamera');

  durationInput.value = uiPrefs.animDuration;
  snakeCheckbox.checked = Boolean(uiPrefs.animFadingSnake);
  snakeTimeRow.classList.toggle('hidden', !snakeCheckbox.checked);
  snakeHoursInput.value = uiPrefs.animSnakeHours;
  followCameraCb.checked = Boolean(uiPrefs.animFollowCamera);
  updateAnimStatsUi();
}

function initAnimationControls() {
  const durationInput = document.getElementById('animDuration');
  const snakeCheckbox = document.getElementById('animFadingSnake');
  const snakeTimeRow = document.getElementById('snakeTimeRow');
  const snakeHoursInput = document.getElementById('animSnakeHours');
  const followCameraCb = document.getElementById('animFollowCamera');
  const animBtn = document.getElementById('animBtn');

  syncAnimationControls(state.uiPrefs);

  durationInput.addEventListener('input', () => {
    state.uiPrefs.animDuration = Math.max(1, parseFloat(durationInput.value) || 10);
    saveUiPrefs(state.uiPrefs);
    updateAnimStatsUi();
  });

  snakeCheckbox.addEventListener('change', () => {
    snakeTimeRow.classList.toggle('hidden', !snakeCheckbox.checked);
    state.uiPrefs.animFadingSnake = snakeCheckbox.checked;
    saveUiPrefs(state.uiPrefs);
  });

  snakeHoursInput.addEventListener('input', () => {
    state.uiPrefs.animSnakeHours = Math.max(1, parseFloat(snakeHoursInput.value) || 5);
    saveUiPrefs(state.uiPrefs);
  });

  followCameraCb.addEventListener('change', () => {
    state.uiPrefs.animFollowCamera = followCameraCb.checked;
    saveUiPrefs(state.uiPrefs);
  });

  animBtn.addEventListener('click', () => {
    if (state.isAnimating) {
      stopAnimation(map, state, true);
      return;
    }

    if (state.filteredPoints.length === 0) return;

    const options = {
      durationSec: parseFloat(durationInput.value) || 10,
      fadingSnake: snakeCheckbox.checked,
      snakeHours: parseFloat(snakeHoursInput.value) || 5,
      followCamera: followCameraCb.checked
    };

    const started = startAnimation(
      map,
      state,
      options,
      () => {
        clearRouteLayers(map);
        updateAnimButtonUi(true);
      },
      () => {
        updateAnimButtonUi(false);
        runPhase3({ shouldFitBounds: false });
      }
    );

    if (!started) updateAnimButtonUi(false);
  });
}

function initConfigBackupControls(poiCallbacks) {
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
      ensureAnimationStopped();
      const text = await file.text();
      const imported = parseConfigImport(text, state);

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
      syncAnimationControls(state.uiPrefs);

      setBaseMap(state.display.baseMap);
      renderPoiCircles(state.pois, state.uiPrefs.showPoiCircles);

      if (state.rawPoints.length > 0) {
        runPhase1({ shouldFitBounds: false });
      } else {
        setFogVisible(state.display.renderMode === 'fog');
        if (state.display.renderMode === 'fog') {
          syncFogCanvas(map, state.display);
        }
      }

      alert('Nastavení bylo importováno.');
    } catch (err) {
      alert(`Chyba při importu JSON: ${err.message || err}`);
    } finally {
      importInput.value = '';
    }
  });
}

function initCsvUpload() {
  const input = document.getElementById('csvFileInput');
  const clearBtn = document.getElementById('clearCsvBtn');

  input.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const { points, text, name } = await parseCsvFile(file);
      loadPointsData(points, name, { shouldFitBounds: true });
      saveLastCsv(name, text).catch(() => {});
    } catch (err) {
      alert(`Chyba při čtení CSV: ${err.message || err}`);
    }
  });

  clearBtn.addEventListener('click', clearLoadedData);
}

function init() {
  registerServiceWorker();

  map = initMap('map', state.display.baseMap);
  renderPoiCircles(state.pois, state.uiPrefs.showPoiCircles);

  map.on('move', () => {
    if (state.display.renderMode === 'fog' && !state.isAnimating) {
      syncFogCanvas(map, state.display);
    }
  });

  map.on('zoomend', () => {
    updateRoutePhysicalWeights(map, state.display);
    updateAnimPhysicalWeights(map, state.display);
    if (state.display.renderMode === 'fog' && !state.isAnimating) {
      syncFogCanvas(map, state.display);
    }
  });

  initLayoutControls(map, () => {
    if (state.display.renderMode === 'fog' && !state.isAnimating) {
      syncFogCanvas(map, state.display);
    }
  });

  initCsvUpload();

  initFilterControls({
    onFilterChange: () => runPhase2({ shouldFitBounds: true }),
    onStepDay: direction => {
      const { dateFrom, dateTo } = getRawDateInputValues();
      const sortedDays = getSortedDayKeys(state.dailySummary);
      const targetDay = getAdjacentDayKey(sortedDays, dateFrom, dateTo, direction);
      if (targetDay) handleDaySelect(targetDay);
    },
    onPreset: preset => {
      const sortedDays = getSortedDayKeys(state.dailySummary);
      const range = computePresetDateRange(sortedDays, preset);
      if (!range) return;
      ensureAnimationStopped();
      setDateRangeInputs(range.fromDay, range.toDay);
      runPhase2({ shouldFitBounds: true });
    }
  });

  initDisplayControls(state.display, {
    onBaseMapChange: mapKey => setBaseMap(mapKey),
    onDisplayChange: (modeChanged = false) => {
      if (modeChanged) ensureAnimationStopped();
      if (state.rawPoints.length > 0) {
        runPhase3({ shouldFitBounds: false });
      } else {
        setFogVisible(state.display.renderMode === 'fog');
        if (state.display.renderMode === 'fog') {
          syncFogCanvas(map, state.display);
        }
      }
    }
  });

  initParamsControls(state, {
    onCleaningChange: () => runPhase1({ shouldFitBounds: false })
  });

  const poiCallbacks = {
    onPoisChange: () => {
      renderPoiCircles(state.pois, state.uiPrefs.showPoiCircles);
      runPoiOnlyRefresh();
    },
    onToggleCircles: visible => {
      renderPoiCircles(state.pois, visible);
    },
    onFocusPoi: poi => {
      focusMapOnPoi(poi);
    }
  };
  initPoiPanel(state, poiCallbacks);

  initDaysListControls(state.uiPrefs, () => {
    renderDaysList(state.dailySummary, handleDaySelect);
  });

  initAnimationControls();
  initConfigBackupControls(poiCallbacks);

  initGpxModal({
    getRawPoints: () => state.rawPoints,
    getParams: () => state.params,
    getCleaningOptions: () => state.cleaningOptions,
    getDropoutMode: () => state.display.dropoutMode,
    getDateFilterRange
  });

  if (state.display.renderMode === 'fog') {
    setFogVisible(true);
  }

  setTimeout(() => {
    map.invalidateSize();
    if (state.display.renderMode === 'fog' && !state.isAnimating) {
      syncFogCanvas(map, state.display);
    }
  }, 200);

  loadLastCsv().then(saved => {
    if (saved && saved.text) {
      const points = parseCsvText(saved.text);
      if (points.length > 0) {
        loadPointsData(points, saved.name || 'ulozeny.csv', { shouldFitBounds: true });
      }
    }
  }).catch(() => {});
}

init();
