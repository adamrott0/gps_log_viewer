import { formatDayKey } from '../utils/format.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW_W = 600;
const VIEW_H = 185;
const PAD_L = 48;
const PAD_R = 12;
const PAD_T = 10;
const PAD_B = 26;
const PLOT_W = VIEW_W - PAD_L - PAD_R;
const PLOT_H = VIEW_H - PAD_T - PAD_B;

function svgEl(tag, attrs = {}, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = text;
  return el;
}

function dayKeyToEpochDay(dayKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey || '');
  if (!m) return 0;
  return Math.floor(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)) / 86400000);
}

function epochDayToDayKey(epochDay) {
  const d = new Date(epochDay * 86400000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function niceMax(val) {
  if (!val || val <= 0) return 1;
  const exp = Math.floor(Math.log10(val));
  const base = Math.pow(10, exp);
  const norm = val / base;
  let step;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * base;
}

function formatAxisVal(v) {
  if (v === 0) return '0';
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return Number(v.toFixed(1)).toString();
  return Number(v.toFixed(2)).toString();
}

function buildAxisFrame(svg, yMax, minDay, spanDays) {
  const baseY = PAD_T + PLOT_H;
  const ticks = [0, yMax / 2, yMax];

  for (let i = 0; i < ticks.length; i++) {
    const val = ticks[i];
    const y = baseY - (val / yMax) * PLOT_H;
    svg.appendChild(svgEl('line', {
      x1: PAD_L,
      y1: y.toFixed(1),
      x2: VIEW_W - PAD_R,
      y2: y.toFixed(1),
      stroke: i === 0 ? '#cbd5e1' : '#e2e8f0',
      'stroke-width': 1
    }));
    svg.appendChild(svgEl('text', {
      x: PAD_L - 6,
      y: (y + 3.5).toFixed(1),
      'text-anchor': 'end',
      fill: '#64748b',
      'font-size': 10
    }, formatAxisVal(val)));
  }

  const xLabels = spanDays === 0
    ? [{ x: PAD_L + PLOT_W / 2, anchor: 'middle', label: formatDayKey(epochDayToDayKey(minDay)) }]
    : spanDays >= 4
      ? [
          { x: PAD_L, anchor: 'start', label: formatDayKey(epochDayToDayKey(minDay)) },
          { x: PAD_L + PLOT_W / 2, anchor: 'middle', label: formatDayKey(epochDayToDayKey(Math.round(minDay + spanDays / 2))) },
          { x: VIEW_W - PAD_R, anchor: 'end', label: formatDayKey(epochDayToDayKey(minDay + spanDays)) }
        ]
      : [
          { x: PAD_L, anchor: 'start', label: formatDayKey(epochDayToDayKey(minDay)) },
          { x: VIEW_W - PAD_R, anchor: 'end', label: formatDayKey(epochDayToDayKey(minDay + spanDays)) }
        ];

  for (let i = 0; i < xLabels.length; i++) {
    const item = xLabels[i];
    svg.appendChild(svgEl('text', {
      x: item.x.toFixed(1),
      y: VIEW_H - 7,
      'text-anchor': item.anchor,
      fill: '#64748b',
      'font-size': 10
    }, item.label));
  }
}

export function initExploredChartModal({ getExploredProgress, onSelectDay }) {
  const modal = document.getElementById('exploredChartModal');
  const openBtn = document.getElementById('openExploredChartBtn');
  const closeBtn = document.getElementById('exploredChartCloseBtn');
  const summaryEl = document.getElementById('exploredChartSummary');
  const hoverTextEl = document.getElementById('exploredChartHoverText');
  const selectDayBtn = document.getElementById('exploredChartSelectDayBtn');
  const dailySvg = document.getElementById('exploredDailyChart');
  const cumSvg = document.getElementById('exploredCumulativeChart');

  let renderedPoints = [];
  let dailyBars = [];
  let dailyGuide = null;
  let cumGuide = null;
  let cumDot = null;
  let activeIdx = -1;

  function setActiveIndex(idx) {
    if (idx < 0 || idx >= renderedPoints.length) return;
    if (activeIdx >= 0 && dailyBars[activeIdx]) {
      dailyBars[activeIdx].setAttribute('fill', '#2563eb');
    }
    activeIdx = idx;
    const pt = renderedPoints[idx];
    if (dailyBars[idx]) {
      dailyBars[idx].setAttribute('fill', '#1d4ed8');
    }
    if (dailyGuide) {
      dailyGuide.setAttribute('x1', pt.x.toFixed(1));
      dailyGuide.setAttribute('x2', pt.x.toFixed(1));
      dailyGuide.style.display = 'inline';
    }
    if (cumGuide) {
      cumGuide.setAttribute('x1', pt.x.toFixed(1));
      cumGuide.setAttribute('x2', pt.x.toFixed(1));
      cumGuide.style.display = 'inline';
    }
    if (cumDot) {
      cumDot.setAttribute('cx', pt.x.toFixed(1));
      cumDot.setAttribute('cy', pt.cumY.toFixed(1));
      cumDot.style.display = 'inline';
    }
    hoverTextEl.textContent =
      `${formatDayKey(pt.dayKey)} — New: ${pt.newAreaKm2.toFixed(2)} km² | ` +
      `Total: ${pt.cumulativeAreaKm2.toFixed(2)} km²`;
    selectDayBtn.classList.remove('hidden');
  }

  function handlePointer(svg, event) {
    if (renderedPoints.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * VIEW_W;

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < renderedPoints.length; i++) {
      const d = Math.abs(renderedPoints[i].x - svgX);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    setActiveIndex(bestIdx);
  }

  function renderCharts(progress) {
    dailySvg.innerHTML = '';
    cumSvg.innerHTML = '';
    renderedPoints = [];
    dailyBars = [];
    dailyGuide = null;
    cumGuide = null;
    cumDot = null;
    activeIdx = -1;
    selectDayBtn.classList.add('hidden');

    const daily = (progress && progress.daily) || [];
    if (daily.length === 0) {
      summaryEl.textContent = 'No data in the current filter.';
      hoverTextEl.textContent = '';
      return;
    }

    let peak = daily[0];
    let maxDaily = 0;
    for (let i = 0; i < daily.length; i++) {
      if (daily[i].newAreaKm2 > maxDaily) {
        maxDaily = daily[i].newAreaKm2;
        peak = daily[i];
      }
    }
    const totalKm2 = progress.totalKm2 || 0;

    summaryEl.textContent =
      `Active days: ${daily.length} | ` +
      `Total: ${totalKm2.toFixed(2)} km² | ` +
      `Peak day: ${formatDayKey(peak.dayKey)} (${peak.newAreaKm2.toFixed(2)} km²)`;
    hoverTextEl.textContent = 'Hover or tap a chart to inspect a day';

    const epochDays = daily.map(d => dayKeyToEpochDay(d.dayKey));
    const minDay = epochDays[0];
    const maxDay = epochDays[epochDays.length - 1];
    const spanDays = Math.max(0, maxDay - minDay);

    const barW = spanDays === 0
      ? 24
      : Math.min(22, Math.max(2, (PLOT_W / (spanDays + 1)) * 0.78));
    const innerPad = Math.min(12, barW / 2);
    const usableW = Math.max(1, PLOT_W - innerPad * 2);

    const dailyYMax = niceMax(maxDaily);
    const cumYMax = niceMax(totalKm2);
    const baseY = PAD_T + PLOT_H;

    buildAxisFrame(dailySvg, dailyYMax, minDay, spanDays);
    buildAxisFrame(cumSvg, cumYMax, minDay, spanDays);

    dailyGuide = svgEl('line', {
      x1: PAD_L,
      y1: PAD_T,
      x2: PAD_L,
      y2: baseY,
      stroke: '#94a3b8',
      'stroke-width': 1,
      'stroke-dasharray': '3,3'
    });
    dailyGuide.style.display = 'none';
    dailySvg.appendChild(dailyGuide);

    cumGuide = svgEl('line', {
      x1: PAD_L,
      y1: PAD_T,
      x2: PAD_L,
      y2: baseY,
      stroke: '#94a3b8',
      'stroke-width': 1,
      'stroke-dasharray': '3,3'
    });
    cumGuide.style.display = 'none';
    cumSvg.appendChild(cumGuide);

    for (let i = 0; i < daily.length; i++) {
      const d = daily[i];
      const x = spanDays === 0
        ? PAD_L + PLOT_W / 2
        : PAD_L + innerPad + ((epochDays[i] - minDay) / spanDays) * usableW;
      const barH = (d.newAreaKm2 / dailyYMax) * PLOT_H;
      const barY = baseY - barH;
      const cumY = baseY - (d.cumulativeAreaKm2 / cumYMax) * PLOT_H;

      renderedPoints.push({
        dayKey: d.dayKey,
        newAreaKm2: d.newAreaKm2,
        cumulativeAreaKm2: d.cumulativeAreaKm2,
        x,
        cumY
      });

      const bar = svgEl('rect', {
        x: (x - barW / 2).toFixed(1),
        y: (barH > 0 ? Math.min(baseY - 1, barY) : baseY - 0.5).toFixed(1),
        width: barW.toFixed(1),
        height: (barH > 0 ? Math.max(1, barH) : 0.5).toFixed(1),
        rx: barW >= 6 ? 1.5 : 0,
        fill: '#2563eb'
      });
      dailySvg.appendChild(bar);
      dailyBars.push(bar);
    }

    if (renderedPoints.length === 1) {
      const p = renderedPoints[0];
      cumSvg.appendChild(svgEl('circle', {
        cx: p.x.toFixed(1),
        cy: p.cumY.toFixed(1),
        r: 4,
        fill: '#2563eb'
      }));
    } else {
      // step-after line keeps total flat between trips and rises on discovery days
      let lineD = `M ${renderedPoints[0].x.toFixed(1)} ${renderedPoints[0].cumY.toFixed(1)}`;
      for (let i = 1; i < renderedPoints.length; i++) {
        const prev = renderedPoints[i - 1];
        const curr = renderedPoints[i];
        lineD += ` H ${curr.x.toFixed(1)} V ${curr.cumY.toFixed(1)}`;
        if (i === renderedPoints.length - 1 && prev.x === curr.x) {
          lineD += ` L ${curr.x.toFixed(1)} ${curr.cumY.toFixed(1)}`;
        }
      }
      const first = renderedPoints[0];
      const last = renderedPoints[renderedPoints.length - 1];
      const areaD = `${lineD} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;

      cumSvg.appendChild(svgEl('path', {
        d: areaD,
        fill: 'rgba(37, 99, 235, 0.14)'
      }));
      cumSvg.appendChild(svgEl('path', {
        d: lineD,
        fill: 'none',
        stroke: '#2563eb',
        'stroke-width': 2,
        'stroke-linejoin': 'round'
      }));
    }

    cumDot = svgEl('circle', {
      cx: PAD_L,
      cy: baseY,
      r: 4,
      fill: '#1d4ed8',
      stroke: '#ffffff',
      'stroke-width': 1.5
    });
    cumDot.style.display = 'none';
    cumSvg.appendChild(cumDot);
  }

  dailySvg.addEventListener('pointermove', e => handlePointer(dailySvg, e));
  dailySvg.addEventListener('pointerdown', e => handlePointer(dailySvg, e));
  cumSvg.addEventListener('pointermove', e => handlePointer(cumSvg, e));
  cumSvg.addEventListener('pointerdown', e => handlePointer(cumSvg, e));

  selectDayBtn.addEventListener('click', () => {
    if (activeIdx < 0 || activeIdx >= renderedPoints.length) return;
    const dayKey = renderedPoints[activeIdx].dayKey;
    modal.close();
    if (onSelectDay) onSelectDay(dayKey);
  });

  openBtn.addEventListener('click', () => {
    renderCharts(getExploredProgress());
    modal.showModal();
  });

  closeBtn.addEventListener('click', () => {
    modal.close();
  });

  modal.addEventListener('click', e => {
    if (e.target === modal) modal.close();
  });
}
