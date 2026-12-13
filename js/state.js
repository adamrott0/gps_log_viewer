import { loadParams, loadPois, createDefaultDisplay } from './config.js';

export const state = {
  params: loadParams(),
  pois: loadPois(),

  cleaningOptions: {
    cleanJumps: true,
    cleanNoise: true
  },

  display: createDefaultDisplay(),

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

  dailySummary: {},

  isAnimating: false,
  isPickingPoi: false
};
