import { saveUiPrefs } from '../data/settingsStore.js';
import { clearRouteLayers } from '../map/routeRenderer.js';
import { startAnimation, stopAnimation } from '../map/animator.js';

export function updateAnimButtonUi(running) {
  const btn = document.getElementById('animBtn');
  btn.textContent = running ? 'Stop Animation' : 'Start Animation';
  btn.classList.toggle('btn-danger', running);
  btn.classList.toggle('btn-primary', !running);
}

export function updateAnimStatsUi(filteredPoints = []) {
  const infoEl = document.getElementById('animInfo');
  const pts = filteredPoints.length;
  if (pts === 0) {
    infoEl.textContent = 'Speed: 0 pts/s | 0 s/day';
    return;
  }

  const sec = Math.max(1, parseFloat(document.getElementById('animDuration').value) || 10);
  const ptsPerSec = (pts / sec).toFixed(0);
  let days = 0;
  if (pts > 1) {
    days = (filteredPoints[pts - 1].ts - filteredPoints[0].ts) / 86400000;
  }
  const secPerDay = days > 0 ? (sec / days).toFixed(2) : '0';
  infoEl.textContent = `Speed: ${ptsPerSec} pts/s | ${secPerDay} s/day`;
}

export function syncAnimationControls(uiPrefs, filteredPoints = []) {
  const durationInput = document.getElementById('animDuration');
  const snakeCheckbox = document.getElementById('animFadingSnake');
  const snakeTimeRow = document.getElementById('snakeTimeRow');
  const snakeHoursInput = document.getElementById('animSnakeHours');
  const followCameraCb = document.getElementById('animFollowCamera');

  durationInput.value = uiPrefs.animDuration;
  snakeCheckbox.checked = Boolean(uiPrefs.animFadingSnake);
  snakeTimeRow.classList.toggle('hidden', !snakeCheckbox.checked);
  snakeHoursInput.value = uiPrefs.animSnakeHours;
  followCameraCb.checked = Boolean(uiPrefs.animFollowCamera);
  updateAnimStatsUi(filteredPoints);
}

export function ensureAnimationStopped(map, state) {
  if (!state.isAnimating) return;
  stopAnimation(map, state, false);
  updateAnimButtonUi(false);
}

export function initAnimationControls(state, map, { onFinish } = {}) {
  const durationInput = document.getElementById('animDuration');
  const snakeCheckbox = document.getElementById('animFadingSnake');
  const snakeTimeRow = document.getElementById('snakeTimeRow');
  const snakeHoursInput = document.getElementById('animSnakeHours');
  const followCameraCb = document.getElementById('animFollowCamera');
  const animBtn = document.getElementById('animBtn');

  syncAnimationControls(state.uiPrefs, state.filteredPoints);

  durationInput.addEventListener('input', () => {
    state.uiPrefs.animDuration = Math.max(1, parseFloat(durationInput.value) || 10);
    saveUiPrefs(state.uiPrefs);
    updateAnimStatsUi(state.filteredPoints);
  });

  snakeCheckbox.addEventListener('change', () => {
    snakeTimeRow.classList.toggle('hidden', !snakeCheckbox.checked);
    state.uiPrefs.animFadingSnake = snakeCheckbox.checked;
    saveUiPrefs(state.uiPrefs);
  });

  snakeHoursInput.addEventListener('input', () => {
    state.uiPrefs.animSnakeHours = Math.max(1, parseFloat(snakeHoursInput.value) || 5);
    saveUiPrefs(state.uiPrefs);
  });

  followCameraCb.addEventListener('change', () => {
    state.uiPrefs.animFollowCamera = followCameraCb.checked;
    saveUiPrefs(state.uiPrefs);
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
        if (onFinish) onFinish();
      }
    );

    if (!started) updateAnimButtonUi(false);
  });
}
