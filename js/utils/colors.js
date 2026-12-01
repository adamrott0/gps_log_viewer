import { RENDER_LIMITS } from '../config.js';

export function getTimeGradientColor(index, total) {
  if (total <= 1) return '#ff0000';
  const hue = Math.floor(270 - (index / (total - 1)) * 270);
  return `hsl(${hue}, 100%, 50%)`;
}

export function getSpeedColor(speedKmh) {
  const maxSpeed = RENDER_LIMITS.maxSpeedScaleKmh;
  const clamped = Math.max(0, Math.min(speedKmh, maxSpeed));
  const hue = Math.floor(240 - (Math.sqrt(clamped) / Math.sqrt(maxSpeed)) * 240);
  return `hsl(${hue}, 100%, 50%)`;
}

export function getOrCreateEventColor(eventColorsMap, eventName) {
  if (!eventColorsMap[eventName]) {
    eventColorsMap[eventName] = `hsl(${Math.floor(Math.random() * 360)}, 80%, 45%)`;
  }
  return eventColorsMap[eventName];
}
