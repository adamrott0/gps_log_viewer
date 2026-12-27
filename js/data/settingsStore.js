import {
  DEFAULT_PARAMS,
  DEFAULT_CLEANING_OPTIONS,
  DEFAULT_UI_PREFS,
  DEFAULT_DISPLAY,
  BASE_MAPS,
  createDefaultDisplay
} from '../config.js';

const PARAMS_STORAGE_KEY = 'gpstracker_params_v1';
const POIS_STORAGE_KEY = 'gpstracker_pois_v1';
const CLEANING_STORAGE_KEY = 'gpstracker_cleaning_v1';
const DISPLAY_STORAGE_KEY = 'gpstracker_display_v1';
const UI_PREFS_STORAGE_KEY = 'gpstracker_ui_v1';

function readStorageJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function sanitizeParams(raw, base = DEFAULT_PARAMS) {
  const fallback = { ...DEFAULT_PARAMS, ...base };
  if (!raw || typeof raw !== 'object') return fallback;

  const positiveKeys = [
    'jumpMaxSpeedKmh',
    'jumpReturnMaxDistKm',
    'noiseRadiusM',
    'noiseMinTimeMin',
    'dropoutMinTimeMin',
    'dropoutMinDistM',
    'poiGracePeriodMin'
  ];
  for (let i = 0; i < positiveKeys.length; i++) {
    const k = positiveKeys[i];
    const v = Number(raw[k]);
    if (Number.isFinite(v) && v > 0) fallback[k] = v;
  }

  const maxJump = Number(raw.dropoutMaxDistM);
  if (Number.isFinite(maxJump) && maxJump >= 0) {
    fallback.dropoutMaxDistM = maxJump;
  }

  const burst = Number(raw.jumpMaxBurst);
  if (Number.isFinite(burst) && burst >= 1) {
    fallback.jumpMaxBurst = Math.max(1, Math.round(burst));
  }

  return fallback;
}

export function sanitizePois(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    const radius = Number(item.radius);
    if (
      !name ||
      !Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lon) || lon < -180 || lon > 180 ||
      !Number.isFinite(radius) || radius < 5
    ) {
      continue;
    }
    const id = typeof item.id === 'string' && item.id.trim()
      ? item.id.trim()
      : `poi_${Date.now()}_${i}`;
    out.push({ id, name, lat, lon, radius });
  }
  return out;
}

export function sanitizeCleaningOptions(raw, base = DEFAULT_CLEANING_OPTIONS) {
  const fallback = {
    cleanJumps: Boolean(base.cleanJumps),
    cleanNoise: Boolean(base.cleanNoise)
  };
  if (!raw || typeof raw !== 'object') return fallback;
  return {
    cleanJumps: raw.cleanJumps !== undefined ? Boolean(raw.cleanJumps) : fallback.cleanJumps,
    cleanNoise: raw.cleanNoise !== undefined ? Boolean(raw.cleanNoise) : fallback.cleanNoise
  };
}

export function sanitizeDisplay(raw, base = createDefaultDisplay()) {
  const validModes = ['track', 'heatmap', 'fog'];
  const validDropouts = ['split', 'dash', 'ignore'];
  const validColors = ['solid', 'time', 'speed'];

  const fallback = {
    baseMap: BASE_MAPS[base.baseMap] ? base.baseMap : 'osm',
    renderMode: validModes.includes(base.renderMode) ? base.renderMode : 'track',
    dropoutMode: validDropouts.includes(base.dropoutMode) ? base.dropoutMode : 'split',
    modes: {
      track: { ...DEFAULT_DISPLAY.modes.track, ...(base.modes && base.modes.track) },
      heatmap: { ...DEFAULT_DISPLAY.modes.heatmap, ...(base.modes && base.modes.heatmap) },
      fog: { ...DEFAULT_DISPLAY.modes.fog, ...(base.modes && base.modes.fog) }
    }
  };

  if (!raw || typeof raw !== 'object') return fallback;

  const baseMap = BASE_MAPS[raw.baseMap] ? raw.baseMap : fallback.baseMap;
  const renderMode = validModes.includes(raw.renderMode) ? raw.renderMode : fallback.renderMode;
  const dropoutMode = validDropouts.includes(raw.dropoutMode) ? raw.dropoutMode : fallback.dropoutMode;

  const validExploredStyles = ['clear', 'time', 'highlightNew'];
  const modes = {};
  const rawModes = raw.modes && typeof raw.modes === 'object' ? raw.modes : {};
  for (let i = 0; i < validModes.length; i++) {
    const key = validModes[i];
    const bm = fallback.modes[key];
    const m = rawModes[key] && typeof rawModes[key] === 'object' ? rawModes[key] : {};
    const weight = Number(m.lineWeight);
    const opacity = Number(m.lineOpacity);
    const meters = Number(m.physicalWidthMeters);
    const modeObj = {
      colorMode: validColors.includes(m.colorMode) ? m.colorMode : bm.colorMode,
      baseColor: typeof m.baseColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.baseColor)
        ? m.baseColor
        : bm.baseColor,
      lineWeight: Number.isFinite(weight) && weight >= 1 && weight <= 40
        ? Math.round(weight)
        : bm.lineWeight,
      lineOpacity: Number.isFinite(opacity) && opacity >= 5 && opacity <= 100
        ? Math.round(opacity)
        : bm.lineOpacity,
      physicalWidth: m.physicalWidth !== undefined ? Boolean(m.physicalWidth) : Boolean(bm.physicalWidth),
      physicalWidthMeters: Number.isFinite(meters) && meters >= 1
        ? meters
        : bm.physicalWidthMeters
    };
    if (key === 'fog') {
      const tint = Number(m.tintOpacity);
      modeObj.exploredStyle = validExploredStyles.includes(m.exploredStyle)
        ? m.exploredStyle
        : bm.exploredStyle;
      modeObj.tintOpacity = Number.isFinite(tint) && tint >= 5 && tint <= 100
        ? Math.round(tint)
        : bm.tintOpacity;
      modeObj.highlightColor = typeof m.highlightColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.highlightColor)
        ? m.highlightColor
        : bm.highlightColor;
    }
    modes[key] = modeObj;
  }

  return { baseMap, renderMode, dropoutMode, modes };
}

export function sanitizeUiPrefs(raw, base = DEFAULT_UI_PREFS) {
  const fallback = { ...DEFAULT_UI_PREFS, ...base };
  if (!raw || typeof raw !== 'object') return fallback;

  const animDuration = Number(raw.animDuration);
  const animSnakeHours = Number(raw.animSnakeHours);

  // migrate legacy dayListSort ('dist' | 'explored' | 'date') to metric + sort
  let dayListMetric = raw.dayListMetric === 'dist' || raw.dayListMetric === 'explored'
    ? raw.dayListMetric
    : null;
  let dayListSort = raw.dayListSort === 'highest' || raw.dayListSort === 'newest'
    ? raw.dayListSort
    : null;

  if (!dayListSort) {
    if (raw.dayListSort === 'date') {
      dayListSort = 'newest';
      if (!dayListMetric) dayListMetric = 'dist';
    } else if (raw.dayListSort === 'explored') {
      dayListSort = 'highest';
      if (!dayListMetric) dayListMetric = 'explored';
    } else if (raw.dayListSort === 'dist') {
      dayListSort = 'highest';
      if (!dayListMetric) dayListMetric = 'dist';
    }
  }

  return {
    dayListCount: raw.dayListCount === '10' || raw.dayListCount === 'all'
      ? raw.dayListCount
      : fallback.dayListCount,
    dayListMetric: dayListMetric || fallback.dayListMetric,
    dayListSort: dayListSort || fallback.dayListSort,
    animDuration: Number.isFinite(animDuration) && animDuration >= 1
      ? animDuration
      : fallback.animDuration,
    animFadingSnake: raw.animFadingSnake !== undefined
      ? Boolean(raw.animFadingSnake)
      : Boolean(fallback.animFadingSnake),
    animSnakeHours: Number.isFinite(animSnakeHours) && animSnakeHours >= 1
      ? animSnakeHours
      : fallback.animSnakeHours,
    animFollowCamera: raw.animFollowCamera !== undefined
      ? Boolean(raw.animFollowCamera)
      : Boolean(fallback.animFollowCamera),
    showPoiCircles: raw.showPoiCircles !== undefined
      ? Boolean(raw.showPoiCircles)
      : Boolean(fallback.showPoiCircles)
  };
}

export function loadParams() {
  const data = readStorageJson(PARAMS_STORAGE_KEY);
  return data ? sanitizeParams(data) : { ...DEFAULT_PARAMS };
}

export function saveParams(params) {
  writeStorageJson(PARAMS_STORAGE_KEY, params);
}

export function loadPois() {
  const data = readStorageJson(POIS_STORAGE_KEY);
  return data ? sanitizePois(data) : [];
}

export function savePois(pois) {
  writeStorageJson(POIS_STORAGE_KEY, pois);
}

export function loadCleaningOptions() {
  const data = readStorageJson(CLEANING_STORAGE_KEY);
  return data ? sanitizeCleaningOptions(data) : { ...DEFAULT_CLEANING_OPTIONS };
}

export function saveCleaningOptions(options) {
  writeStorageJson(CLEANING_STORAGE_KEY, options);
}

export function loadDisplay() {
  const data = readStorageJson(DISPLAY_STORAGE_KEY);
  return data ? sanitizeDisplay(data) : createDefaultDisplay();
}

export function saveDisplay(display) {
  writeStorageJson(DISPLAY_STORAGE_KEY, display);
}

export function loadUiPrefs() {
  const data = readStorageJson(UI_PREFS_STORAGE_KEY);
  return data ? sanitizeUiPrefs(data) : { ...DEFAULT_UI_PREFS };
}

export function saveUiPrefs(prefs) {
  writeStorageJson(UI_PREFS_STORAGE_KEY, prefs);
}

export function buildConfigExport(state) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    params: { ...state.params },
    cleaningOptions: { ...state.cleaningOptions },
    display: sanitizeDisplay(state.display),
    uiPrefs: { ...state.uiPrefs },
    pois: state.pois.map(p => ({ ...p }))
  };
}

export function parseConfigImport(jsonText, currentState = null) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON file.');
  }

  const keys = ['params', 'cleaningOptions', 'display', 'uiPrefs', 'pois'];
  const hasAny = keys.some(k => Object.prototype.hasOwnProperty.call(parsed, k));
  if (!hasAny) {
    throw new Error('File does not contain valid settings.');
  }

  const baseParams = currentState && currentState.params ? currentState.params : DEFAULT_PARAMS;
  const baseCleaning = currentState && currentState.cleaningOptions
    ? currentState.cleaningOptions
    : DEFAULT_CLEANING_OPTIONS;
  const baseDisplay = currentState && currentState.display ? currentState.display : createDefaultDisplay();
  const baseUi = currentState && currentState.uiPrefs ? currentState.uiPrefs : DEFAULT_UI_PREFS;
  const basePois = currentState && Array.isArray(currentState.pois) ? currentState.pois : [];

  return {
    params: Object.prototype.hasOwnProperty.call(parsed, 'params')
      ? sanitizeParams(parsed.params, baseParams)
      : sanitizeParams(baseParams),
    cleaningOptions: Object.prototype.hasOwnProperty.call(parsed, 'cleaningOptions')
      ? sanitizeCleaningOptions(parsed.cleaningOptions, baseCleaning)
      : sanitizeCleaningOptions(baseCleaning),
    display: Object.prototype.hasOwnProperty.call(parsed, 'display')
      ? sanitizeDisplay(parsed.display, baseDisplay)
      : sanitizeDisplay(baseDisplay),
    uiPrefs: Object.prototype.hasOwnProperty.call(parsed, 'uiPrefs')
      ? sanitizeUiPrefs(parsed.uiPrefs, baseUi)
      : sanitizeUiPrefs(baseUi),
    pois: Object.prototype.hasOwnProperty.call(parsed, 'pois')
      ? (Array.isArray(parsed.pois) ? sanitizePois(parsed.pois) : basePois.map(p => ({ ...p })))
      : basePois.map(p => ({ ...p }))
  };
}
