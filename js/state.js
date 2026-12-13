import {
  loadParams,
  loadPois,
  loadCleaningOptions,
  loadDisplay,
  loadUiPrefs
} from './config.js';

export const state = {
  params: loadParams(),
  pois: loadPois(),
  cleaningOptions: loadCleaningOptions(),
  display: loadDisplay(),
  uiPrefs: loadUiPrefs(),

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
