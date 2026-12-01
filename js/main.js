import { state } from './state.js';
import { parseCsvFile } from './data/loader.js';
import { runCleaningPipeline, detectPoiVisits } from './data/cleaner.js';
import {
  filterByDateRange,
  computeMovementStats,
  computePoiStats,
  computeDailySummary
} from './data/filter.js';
import {
  initMap,
  setBaseMap,
  fitMapToPoints,
  fitMapToDayBounds
} from './map/mapManager.js';
import {
  analyzePointsForRender,
  renderMapLayers,
  clearRouteLayers,
  setEventLayerVisible,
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
  setFilterToDay
} from './ui/filterControls.js';
import { initDisplayControls } from './ui/displayControls.js';
import { initParamsControls, renderDebugInfo } from './ui/paramsControls.js';
import { initPoiPanel } from './ui/poiPanel.js';
import { renderStatsPanel, renderDaysList, initDaysListControls } from './ui/statsPanel.js';
import { renderEventsList } from './ui/eventsPanel.js';
import {
  initSpeedChartControls,
  populateGraphDayDropdown,
  drawSpeedChart,
  destroyChart,
  isGraphOpen,
  getSelectedGraphDay
} from './ui/speedChart.js';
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
    state.params.poiGracePeriodMin
  );
  const { fromTs, toTs } = getDateFilterRange();
  const movementStats = computeMovementStats(state.filteredPoints);
  const poiStats = computePoiStats(state.poiLog, state.pois, fromTs, toTs);
  renderStatsPanel(
    movementStats,
    state.filteredPoints.length,
    state.currentWaypoints.length,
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
    state.graphDataMap = {};
    state.currentEventsData = {};
    state.currentWaypoints = [];
    renderEventsList({}, state.checkedEvents, isFog, {
      onToggleEvent: () => {},
      onToggleAll: () => {}
    });
    const { fromTs, toTs } = getDateFilterRange();
    const movementStats = computeMovementStats([]);
    const poiStats = computePoiStats(state.poiLog, state.pois, fromTs, toTs);
    renderStatsPanel(movementStats, 0, 0, poiStats);
    destroyChart(map);
    return;
  }

  const analysis = analyzePointsForRender(
    state.filteredPoints,
    state.eventColors,
    state.display.dropoutMode
  );

  state.graphDataMap = analysis.graphDataMap;
  state.currentEventsData = analysis.eventsData;
  state.currentWaypoints = analysis.waypoints;

  if (shouldFitBounds) {
    fitMapToPoints(state.filteredPoints);
  }

  renderMapLayers(
    map,
    analysis,
    state.display,
    state.dailySummary,
    state.checkedEvents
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
    analysis.waypoints.length,
    poiStats
  );

  renderEventsList(analysis.eventsData, state.checkedEvents, isFog, {
    onToggleEvent(name, checked) {
      if (checked) state.checkedEvents.add(name);
      else state.checkedEvents.delete(name);
      setEventLayerVisible(map, name, checked);
    },
    onToggleAll(names, checked) {
      for (let i = 0; i < names.length; i++) {
        if (checked) state.checkedEvents.add(names[i]);
        else state.checkedEvents.delete(names[i]);
        setEventLayerVisible(map, names[i], checked);
      }
    }
  });

  const selectedDay = getSelectedGraphDay();
  if (isGraphOpen() && selectedDay) {
    drawSpeedChart(selectedDay, state.graphDataMap, map);
  } else if (!selectedDay) {
    destroyChart(map);
  }
}

function initAnimationControls() {
  const durationInput = document.getElementById('animDuration');
  const snakeCheckbox = document.getElementById('animFadingSnake');
  const snakeTimeRow = document.getElementById('snakeTimeRow');
  const snakeHoursInput = document.getElementById('animSnakeHours');
  const followCameraCb = document.getElementById('animFollowCamera');
  const animBtn = document.getElementById('animBtn');

  durationInput.addEventListener('input', updateAnimStatsUi);

  snakeCheckbox.addEventListener('change', () => {
    snakeTimeRow.classList.toggle('hidden', !snakeCheckbox.checked);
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

function initCsvUpload() {
  const input = document.getElementById('csvFileInput');
  input.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      ensureAnimationStopped();
      const { points, dayKeys } = await parseCsvFile(file);
      state.rawPoints = points;
      state.allDayKeys = dayKeys;
      state.checkedEvents.clear();
      populateGraphDayDropdown(dayKeys);
      runPhase1({ shouldFitBounds: true });
    } catch (err) {
      alert(`Chyba při čtení CSV: ${err.message || err}`);
    }
  });
}

function init() {
  registerServiceWorker();

  map = initMap('map', state.display.baseMap);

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
    onFilterChange: () => runPhase2({ shouldFitBounds: true })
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

  initPoiPanel(state, {
    onPoisChange: () => runPoiOnlyRefresh()
  });

  initDaysListControls(() => {
    renderDaysList(state.dailySummary, handleDaySelect);
  });

  initSpeedChartControls(map, {
    onGraphDayChange(dayKey) {
      if (!dayKey) {
        destroyChart(map);
        return;
      }
      handleDaySelect(dayKey);
    },
    onGraphRedraw() {
      const dayKey = getSelectedGraphDay();
      if (isGraphOpen() && dayKey) {
        drawSpeedChart(dayKey, state.graphDataMap, map);
      }
    },
    onGraphToggle(isOpen) {
      if (state.display.renderMode === 'fog' && !state.isAnimating) {
        syncFogCanvas(map, state.display);
      }
      if (isOpen) {
        const dayKey = getSelectedGraphDay();
        if (dayKey) drawSpeedChart(dayKey, state.graphDataMap, map);
      }
    }
  });

  initAnimationControls();

  initGpxModal({
    getRawPoints: () => state.rawPoints,
    getParams: () => state.params,
    getCleaningOptions: () => state.cleaningOptions,
    getDropoutMode: () => state.display.dropoutMode,
    getDateFilterRange
  });

  setTimeout(() => {
    map.invalidateSize();
  }, 200);
}

init();
