const PARAMS_STORAGE_KEY = 'gpstracker_params_v1';
const POIS_STORAGE_KEY = 'gpstracker_pois_v1';

export const DEFAULT_PARAMS = {
  jumpMaxSpeedKmh: 160,
  jumpReturnMaxDistKm: 1.0,
  jumpMaxBurst: 5,
  noiseRadiusM: 40,
  noiseMinTimeMin: 2,
  dropoutMinTimeMin: 3,
  dropoutMinDistM: 200,
  poiGracePeriodMin: 5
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
  const modeKey = display.modes && display.modes[display.renderMode]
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
    name: 'Turistická (OpenTopoMap)',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap'
  },
  satellite: {
    name: 'Satelitní (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    attribution: 'Tiles © Esri'
  }
};

export function loadParams() {
  try {
    const raw = localStorage.getItem(PARAMS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PARAMS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PARAMS, ...parsed };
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
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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
