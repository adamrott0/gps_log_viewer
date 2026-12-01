import { loadParams, loadPois } from './config.js';

export const state = {
  params: loadParams(),
  pois: loadPois(),

  cleaningOptions: {
    cleanJumps: true,
    cleanNoise: true
  },

  display: {
    baseMap: 'osm',
    renderMode: 'track',
    colorMode: 'solid',
    baseColor: '#ff0000',
    trackColor: '#ff0000',
    fogColor: '#000000',
    lineWeight: 4,
    lineOpacity: 100,
    physicalWidth: false,
    physicalWidthMeters: 10,
    dropoutMode: 'split',
    showWaypoints: false
  },

  rawPoints: [],
  postJumpPoints: [],
  cleanPoints: [],
  filteredPoints: [],
  poiLog: [],
  phase1Stats: {
    jumpsRemoved: 0,
    noiseRemoved: 0,
    noiseClusters: 0,
    dropouts: 0
  },

  allDayKeys: [],
  dailySummary: {},
  graphDataMap: {},
  currentSegments: [],
  currentEventsData: {},
  currentWaypoints: [],

  eventColors: {},
  checkedEvents: new Set(),

  isAnimating: false,
  isPickingPoi: false
};
