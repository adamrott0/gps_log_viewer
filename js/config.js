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
  dayListMetric: 'dist',
  dayListSort: 'highest',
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
      physicalWidthMeters: 200,
      exploredStyle: 'clear',
      tintOpacity: 35,
      highlightColor: '#ff6b00'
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

export const MAPY_API_KEY = 'nmgtIwgF8n9wvQBCY_VUcsezxDLicjdKbuuxCn7nIDE';

const MAPY_ATTRIBUTION = '<a href="https://api.mapy.com/copyright" target="_blank" rel="noopener">&copy; Seznam.cz, a.s. and others</a>';

function createMapyBaseMap(name, mapset) {
  return {
    name,
    url: `https://api.mapy.com/v1/maptiles/${mapset}/256/{z}/{x}/{y}?apikey=${MAPY_API_KEY}`,
    maxZoom: 19,
    attribution: MAPY_ATTRIBUTION,
    provider: 'mapy'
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
  },
  mapy_outdoor: createMapyBaseMap('Mapy.com Outdoor', 'outdoor'),
  mapy_winter: createMapyBaseMap('Mapy.com Winter', 'winter'),
  mapy_aerial: createMapyBaseMap('Mapy.com Aerial', 'aerial')
};
