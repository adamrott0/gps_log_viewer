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
  idleMaxKmh: 1,
  walkMaxKmh: 10,
  bikeMaxKmh: 30
};

export const RENDER_LIMITS = {
  maxGradientChunks: 5000,
  maxSpeedScaleKmh: 150,
  maxSegmentGapMs: 3600000
};

export const RENDER_PRESETS = {
  track: { weight: 4, opacity: 100 },
  heatmap: { weight: 12, opacity: 15 },
  fog: { weight: 16, opacity: 90, baseColor: '#000000' }
};

export const BASE_MAPS = {
  osm: {
    name: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    attribution: '© OpenStreetMap contributors'
  },
  light: {
    name: 'Světlá (Carto Positron)',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    maxZoom: 19,
    attribution: '© OpenStreetMap contributors © CARTO'
  },
  dark: {
    name: 'Tmavá (Carto Dark Matter)',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    maxZoom: 19,
    attribution: '© OpenStreetMap contributors © CARTO'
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
