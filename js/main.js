import { state } from './state.js';
import { parseCsvText } from './data/loader.js';
import { loadLastCsv, clearLastCsv } from './data/storage.js';
import { runCleaningPipeline, detectPoiVisits } from './data/cleaner.js';
import {
  filterByDateRange,
  computeExploredProgress,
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
  buildFogDaySegments,
  renderMapLayers,
  clearRouteLayers,
  updateRoutePhysicalWeights
} from './map/routeRenderer.js';
import { setFogVisible, setFogSegments, setFogPriorContext, syncFogCanvas, requestFogSync } from './map/fogOfWar.js';
import { updateAnimPhysicalWeights } from './map/animator.js';
import { initLayoutControls } from './ui/layoutControls.js';
import {
  initFilterControls,
  getDateFilterRange,
  getRawDateInputValues,
  setDateRangeInputs,
  setFilterToDay,
  clearDateFilterInputs
} from './ui/filterControls.js';
import { initDisplayControls, syncExploredFilterHint } from './ui/displayControls.js';
import { initParamsControls, renderDebugInfo } from './ui/paramsControls.js';
import { initPoiPanel } from './ui/poiPanel.js';
import {
  renderStatsPanel,
  renderDaysList,
  initDaysListControls
} from './ui/statsPanel.js';
import { initGpxModal } from './ui/gpxModal.js';
import { initExploredChartModal } from './ui/exploredChartModal.js';
import {
  updateAnimStatsUi,
  ensureAnimationStopped,
  initAnimationControls
} from './ui/animControls.js';
import { initCsvControls, initConfigBackupControls } from './ui/ioControls.js';

const EMPTY_EXPLORED = { totalKm2: 0, daily: [], byDay: {} };

let map = null;
let cachedAnalysis = null;
let cachedAnalysisPoints = null;
let cachedAnalysisDropoutMode = null;
let cachedAllExplored = null;
let cachedExploredProgress = EMPTY_EXPLORED;
let cachedExploredPoints = null;
let cachedPriorCleanPoints = null;
let cachedPriorFromTs = undefined;

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function syncFogIfActive({ toggleVisibility = false, defer = false } = {}) {
  const isFog = state.display.renderMode === 'fog';
  if (toggleVisibility) {
    setFogVisible(isFog);
  }
  if (isFog && !state.isAnimating) {
    if (defer) {
      requestFogSync(map, state.display);
    } else {
      syncFogCanvas(map, state.display);
    }
  }
}

function resetDataState({ clearFileUi = false } = {}) {
  if (clearFileUi) {
    ensureAnimationStopped(map, state);
    state.rawPoints = [];
    document.getElementById('csvFileInput').value = '';
    document.getElementById('savedCsvRow').classList.add('hidden');
    document.getElementById('savedCsvName').textContent = '';
    clearDateFilterInputs();
  }

  state.postJumpPoints = [];
  state.cleanPoints = [];
  state.filteredPoints = [];
  state.poiLog = [];
  state.phase1Stats = { jumpsRemoved: 0, noiseRemoved: 0, noiseClusters: 0, dropouts: 0 };
  state.dailySummary = {};
  cachedAnalysis = null;
  cachedAnalysisPoints = null;
  cachedAnalysisDropoutMode = null;
  cachedAllExplored = null;
  cachedExploredProgress = EMPTY_EXPLORED;
  cachedExploredPoints = null;
  cachedPriorCleanPoints = null;
  cachedPriorFromTs = undefined;

  clearRouteLayers(map);
  setFogSegments([]);
  setFogPriorContext([], false);
  syncExploredFilterHint(state.display, false);
  syncFogIfActive();

  document.getElementById('statsSection').classList.add('hidden');
  document.getElementById('daysListContainer').innerHTML = '<i>No data yet</i>';
  document.getElementById('debugInfo').innerHTML = '<i>Waiting for data...</i>';
  updateAnimStatsUi(state.filteredPoints);

  if (clearFileUi) {
    clearLastCsv().catch(() => {});
  }
}

function handleDaySelect(dayKey) {
  if (!dayKey) return;
  ensureAnimationStopped(map, state);
  setFilterToDay(dayKey);
  runPhase2({ shouldFitBounds: false });
  if (state.dailySummary[dayKey]) {
    fitMapToDayBounds(state.dailySummary[dayKey]);
  }
}

function runPhase1({ shouldFitBounds = false } = {}) {
  if (state.rawPoints.length === 0) return;
  ensureAnimationStopped(map, state);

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

  cachedAllExplored = computeExploredProgress(state.cleanPoints);
  const dayKeys = Object.keys(state.dailySummary);
  for (let i = 0; i < dayKeys.length; i++) {
    const key = dayKeys[i];
    const exp = cachedAllExplored.byDay[key];
    state.dailySummary[key].newAreaKm2 = exp ? exp.newAreaKm2 : 0;
  }

  renderDebugInfo(state.phase1Stats);
  renderDaysList(state.dailySummary, handleDaySelect);
  runPhase2({ shouldFitBounds });
}

function getOrComputeExploredProgress() {
  if (cachedExploredPoints === state.filteredPoints) {
    return cachedExploredProgress;
  }
  if (state.filteredPoints.length === 0) {
    cachedExploredProgress = EMPTY_EXPLORED;
    cachedExploredPoints = state.filteredPoints;
    return cachedExploredProgress;
  }
  const { hasFilter } = getDateFilterRange();
  if (!hasFilter && cachedAllExplored && state.filteredPoints.length === state.cleanPoints.length) {
    cachedExploredProgress = cachedAllExplored;
    cachedExploredPoints = state.filteredPoints;
    return cachedExploredProgress;
  }
  cachedExploredProgress = computeExploredProgress(state.filteredPoints);
  cachedExploredPoints = state.filteredPoints;
  return cachedExploredProgress;
}

function refreshStatsPanel() {
  const { fromTs, toTs } = getDateFilterRange();
  const movementStats = computeMovementStats(state.filteredPoints);
  const poiStats = computePoiStats(state.poiLog, state.pois, fromTs, toTs);
  const exploredProgress = getOrComputeExploredProgress();
  renderStatsPanel(
    movementStats,
    state.filteredPoints.length,
    poiStats,
    exploredProgress.totalKm2
  );
}

function runPoiOnlyRefresh() {
  if (state.postJumpPoints.length === 0) return;
  state.poiLog = detectPoiVisits(
    state.postJumpPoints,
    state.pois,
    state.params
  );
  refreshStatsPanel();
}

function updatePriorFogContext(fromTs) {
  const hasFrom = Boolean(fromTs);
  syncExploredFilterHint(state.display, hasFrom);
  if (cachedPriorCleanPoints === state.cleanPoints && cachedPriorFromTs === fromTs) {
    return;
  }
  cachedPriorCleanPoints = state.cleanPoints;
  cachedPriorFromTs = fromTs;

  if (!hasFrom) {
    setFogPriorContext([], false);
    return;
  }
  const priorPts = state.cleanPoints.filter(pt => pt.ts < fromTs);
  setFogPriorContext(buildFogDaySegments(priorPts), true);
}

function runPhase2({ shouldFitBounds = false } = {}) {
  const { fromTs, toTs } = getDateFilterRange();
  if (state.cleanPoints.length === 0) {
    syncExploredFilterHint(state.display, Boolean(fromTs));
    return;
  }
  ensureAnimationStopped(map, state);

  state.filteredPoints = filterByDateRange(state.cleanPoints, fromTs, toTs);
  updatePriorFogContext(fromTs);
  updateAnimStatsUi(state.filteredPoints);
  runPhase3({ shouldFitBounds });
}

function getOrBuildAnalysis() {
  if (
    cachedAnalysis &&
    cachedAnalysisPoints === state.filteredPoints &&
    cachedAnalysisDropoutMode === state.display.dropoutMode
  ) {
    return cachedAnalysis;
  }

  cachedAnalysis = analyzePointsForRender(
    state.filteredPoints,
    state.display.dropoutMode
  );
  cachedAnalysisPoints = state.filteredPoints;
  cachedAnalysisDropoutMode = state.display.dropoutMode;
  return cachedAnalysis;
}

function runPhase3({ shouldFitBounds = false, updateStats = true } = {}) {
  if (state.isAnimating) return;

  const isFog = state.display.renderMode === 'fog';
  setFogVisible(isFog);

  if (state.filteredPoints.length === 0) {
    clearRouteLayers(map);
    setFogSegments([]);
    if (isFog) syncFogCanvas(map, state.display);
    if (updateStats) {
      refreshStatsPanel();
    }
    return;
  }

  const analysis = getOrBuildAnalysis();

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

  if (updateStats) {
    refreshStatsPanel();
  }
}

function loadPointsData(points, fileName, { shouldFitBounds = true } = {}) {
  ensureAnimationStopped(map, state);
  state.rawPoints = points;

  const savedRow = document.getElementById('savedCsvRow');
  const savedNameEl = document.getElementById('savedCsvName');
  savedNameEl.textContent = fileName;
  savedRow.classList.remove('hidden');

  if (points.length === 0) {
    resetDataState();
    return;
  }

  runPhase1({ shouldFitBounds });
}

function clearLoadedData() {
  resetDataState({ clearFileUi: true });
}

function init() {
  registerServiceWorker();

  map = initMap('map', state.display.baseMap);
  renderPoiCircles(state.pois, state.uiPrefs.showPoiCircles);

  map.on('move', () => {
    syncFogIfActive({ defer: true });
  });

  map.on('zoomend', () => {
    updateRoutePhysicalWeights(map, state.display);
    updateAnimPhysicalWeights(map, state.display);
    syncFogIfActive();
  });

  initLayoutControls(map, () => {
    syncFogIfActive();
  });

  initCsvControls({
    onLoadPoints: loadPointsData,
    onClearData: clearLoadedData
  });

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
      ensureAnimationStopped(map, state);
      setDateRangeInputs(range.fromDay, range.toDay);
      runPhase2({ shouldFitBounds: true });
    }
  });

  initDisplayControls(state.display, {
    onBaseMapChange: mapKey => setBaseMap(mapKey),
    onDisplayChange: (modeChanged = false) => {
      if (modeChanged) ensureAnimationStopped(map, state);
      if (state.rawPoints.length > 0) {
        runPhase3({ shouldFitBounds: false, updateStats: false });
      } else {
        syncFogIfActive({ toggleVisibility: true });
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

  initAnimationControls(state, map, {
    onFinish: () => runPhase3({ shouldFitBounds: false, updateStats: false })
  });

  initConfigBackupControls(state, poiCallbacks, {
    onBeforeImport: () => ensureAnimationStopped(map, state),
    onAfterImport: () => {
      if (state.rawPoints.length > 0) {
        runPhase1({ shouldFitBounds: false });
      } else {
        syncFogIfActive({ toggleVisibility: true });
      }
    }
  });

  initGpxModal({
    getRawPoints: () => state.rawPoints,
    getParams: () => state.params,
    getCleaningOptions: () => state.cleaningOptions,
    getDropoutMode: () => state.display.dropoutMode,
    getDateFilterRange
  });

  initExploredChartModal({
    getExploredProgress: () => getOrComputeExploredProgress(),
    onSelectDay: handleDaySelect
  });

  if (state.display.renderMode === 'fog') {
    setFogVisible(true);
  }

  setTimeout(() => {
    map.invalidateSize();
    syncFogIfActive();
  }, 200);

  loadLastCsv().then(saved => {
    if (saved && saved.text) {
      const points = parseCsvText(saved.text);
      if (points.length > 0) {
        loadPointsData(points, saved.name || 'saved.csv', { shouldFitBounds: true });
      }
    }
  }).catch(() => {});
}

init();
