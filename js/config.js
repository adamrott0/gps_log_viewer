const PARAMS_STORAGE_KEY = 'gpstracker_params_v1';
const POIS_STORAGE_KEY = 'gpstracker_pois_v1';
const CLEANING_STORAGE_KEY = 'gpstracker_cleaning_v1';
const DISPLAY_STORAGE_KEY = 'gpstracker_display_v1';
const UI_PREFS_STORAGE_KEY = 'gpstracker_ui_v1';

export const DEFAULT_PARAMS = {
  jumpMaxSpeedKmh: 160,
  jumpReturnMaxDistKm: 1.0,
  jumpMaxBurst: 5,
  noiseRadiusM: 40,
  noiseMinTimeMin: 2,
  dropoutMinTimeMin: 3,
  dropoutMinDistM: 200,
  dropoutMaxDistM: 500,
  poiGracePeriodMin: 5
};

export const DEFAULT_CLEANING_OPTIONS = {
  cleanJumps: true,
  cleanNoise: true
};

export const DEFAULT_UI_PREFS = {
  dayListCount: '10',
  dayListSort: 'dist',
  animDuration: 10,
  animFadingSnake: false,
  animSnakeHours: 5,
  animFollowCamera: true,
  showPoiCircles: false
};

export const SPEED_LIMITS = {
  walkMaxKmh: 10,
  bikeMaxKmh: 30
};

export const RENDER_LIMITS = {
  maxGradientChunks: 5000,
  maxSpeedScaleKmh: 150,
  maxSegmentGapMs: 3600000
};

export const DEFAULT_DISPLAY = {
  baseMap: 'osm',
  renderMode: 'track',
  dropoutMode: 'split',
  modes: {
    track: {
      colorMode: 'solid',
      baseColor: '#ff0000',
      lineWeight: 4,
      lineOpacity: 100,
      physicalWidth: false,
      physicalWidthMeters: 10
    },
    heatmap: {
      colorMode: 'solid',
      baseColor: '#ff0000',
      lineWeight: 12,
      lineOpacity: 15,
      physicalWidth: false,
      physicalWidthMeters: 25
    },
    fog: {
      colorMode: 'solid',
      baseColor: '#000000',
      lineWeight: 16,
      lineOpacity: 75,
      physicalWidth: true,
      physicalWidthMeters: 200
    }
  }
};

export function createDefaultDisplay() {
  return {
    baseMap: DEFAULT_DISPLAY.baseMap,
    renderMode: DEFAULT_DISPLAY.renderMode,
    dropoutMode: DEFAULT_DISPLAY.dropoutMode,
    modes: {
      track: { ...DEFAULT_DISPLAY.modes.track },
      heatmap: { ...DEFAULT_DISPLAY.modes.heatmap },
      fog: { ...DEFAULT_DISPLAY.modes.fog }
    }
  };
}

export function getActiveDisplay(display) {
  if (!display || !display.modes) return display;
  const modeKey = display.modes[display.renderMode]
    ? display.renderMode
    : 'track';
  return {
    baseMap: display.baseMap,
    renderMode: modeKey,
    dropoutMode: display.dropoutMode,
    ...display.modes[modeKey]
  };
}

export const BASE_MAPS = {
  osm: {
    name: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    attribution: '© OpenStreetMap contributors'
  },
  topo: {
    name: 'Topographic (OpenTopoMap)',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap'
  },
  satellite: {
    name: 'Satellite (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    attribution: 'Tiles © Esri'
  }
};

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

  const modes = {};
  const rawModes = raw.modes && typeof raw.modes === 'object' ? raw.modes : {};
  for (let i = 0; i < validModes.length; i++) {
    const key = validModes[i];
    const bm = fallback.modes[key];
    const m = rawModes[key] && typeof rawModes[key] === 'object' ? rawModes[key] : {};
    const weight = Number(m.lineWeight);
    const opacity = Number(m.lineOpacity);
    const meters = Number(m.physicalWidthMeters);
    modes[key] = {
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
  }

  return { baseMap, renderMode, dropoutMode, modes };
}

export function sanitizeUiPrefs(raw, base = DEFAULT_UI_PREFS) {
  const fallback = { ...DEFAULT_UI_PREFS, ...base };
  if (!raw || typeof raw !== 'object') return fallback;

  const animDuration = Number(raw.animDuration);
  const animSnakeHours = Number(raw.animSnakeHours);

  return {
    dayListCount: raw.dayListCount === '10' || raw.dayListCount === 'all'
      ? raw.dayListCount
      : fallback.dayListCount,
    dayListSort: raw.dayListSort === 'dist' || raw.dayListSort === 'date'
      ? raw.dayListSort
      : fallback.dayListSort,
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
  try {
    const raw = localStorage.getItem(PARAMS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PARAMS };
    return sanitizeParams(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PARAMS };
  }
}

export function saveParams(params) {
  try {
    localStorage.setItem(PARAMS_STORAGE_KEY, JSON.stringify(params));
  } catch {
    // ignore storage quota errors
  }
}

export function loadPois() {
  try {
    const raw = localStorage.getItem(POIS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizePois(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function savePois(pois) {
  try {
    localStorage.setItem(POIS_STORAGE_KEY, JSON.stringify(pois));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCleaningOptions() {
  try {
    const raw = localStorage.getItem(CLEANING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CLEANING_OPTIONS };
    return sanitizeCleaningOptions(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CLEANING_OPTIONS };
  }
}

export function saveCleaningOptions(options) {
  try {
    localStorage.setItem(CLEANING_STORAGE_KEY, JSON.stringify(options));
  } catch {
    // ignore storage quota errors
  }
}

export function loadDisplay() {
  try {
    const raw = localStorage.getItem(DISPLAY_STORAGE_KEY);
    if (!raw) return createDefaultDisplay();
    return sanitizeDisplay(JSON.parse(raw));
  } catch {
    return createDefaultDisplay();
  }
}

export function saveDisplay(display) {
  try {
    localStorage.setItem(DISPLAY_STORAGE_KEY, JSON.stringify(display));
  } catch {
    // ignore storage quota errors
  }
}

export function loadUiPrefs() {
  try {
    const raw = localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    return sanitizeUiPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function saveUiPrefs(prefs) {
  try {
    localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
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
