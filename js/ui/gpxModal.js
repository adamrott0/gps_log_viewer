import { prepareExportData, buildGpxXml, downloadGpx } from '../data/exporter.js';

export function initGpxModal({
  getRawPoints,
  getParams,
  getCleaningOptions,
  getDropoutMode,
  getDateFilterRange
}) {
  const modal = document.getElementById('gpxModal');
  const openBtn = document.getElementById('openGpxModalBtn');
  const cancelBtn = document.getElementById('gpxCancelBtn');
  const confirmBtn = document.getElementById('gpxConfirmBtn');

  const useFilterCb = document.getElementById('gpxUseFilter');
  const useFilterRow = document.getElementById('gpxUseFilterRow');
  const useFilterLabel = document.getElementById('gpxUseFilterLabel');
  const cleanJumpsCb = document.getElementById('gpxCleanJumps');
  const cleanNoiseCb = document.getElementById('gpxCleanNoise');
  const splitDropoutsCb = document.getElementById('gpxSplitDropouts');
  const includeWaypointsCb = document.getElementById('gpxIncludeWaypoints');
  const summaryEl = document.getElementById('gpxSummary');

  let lastPrepared = null;

  function readOptions() {
    return {
      useFilter: useFilterCb.checked && !useFilterCb.disabled,
      cleanJumps: cleanJumpsCb.checked,
      cleanNoise: cleanNoiseCb.checked,
      splitDropouts: splitDropoutsCb.checked,
      includeWaypoints: includeWaypointsCb.checked
    };
  }

  function updateSummary() {
    const rawPoints = getRawPoints();
    const dateRange = getDateFilterRange();
    lastPrepared = prepareExportData(rawPoints, getParams(), readOptions(), dateRange);
    summaryEl.textContent =
      `Body: ${lastPrepared.pointCount} | ` +
      `Segmenty: ${lastPrepared.segmentCount} | ` +
      `Waypointy: ${lastPrepared.waypointCount}`;
    confirmBtn.disabled = lastPrepared.pointCount === 0;
  }

  openBtn.addEventListener('click', () => {
    const rawPoints = getRawPoints();
    if (rawPoints.length === 0) {
      alert('Není načteno žádné CSV.');
      return;
    }

    const dateRange = getDateFilterRange();
    const cleaning = getCleaningOptions();
    const dropoutMode = getDropoutMode();

    useFilterCb.disabled = !dateRange.hasFilter;
    useFilterCb.checked = dateRange.hasFilter;
    useFilterRow.classList.toggle('disabled-row', !dateRange.hasFilter);
    useFilterLabel.textContent = dateRange.hasFilter
      ? 'Použít aktivní časový filtr'
      : 'Časový filtr (není aktivní – celá data)';

    cleanJumpsCb.checked = cleaning.cleanJumps;
    cleanNoiseCb.checked = cleaning.cleanNoise;
    splitDropoutsCb.checked = dropoutMode !== 'ignore';
    includeWaypointsCb.checked = true;

    updateSummary();
    modal.showModal();
  });

  const checkboxes = [
    useFilterCb,
    cleanJumpsCb,
    cleanNoiseCb,
    splitDropoutsCb,
    includeWaypointsCb
  ];
  for (let i = 0; i < checkboxes.length; i++) {
    checkboxes[i].addEventListener('change', updateSummary);
  }

  cancelBtn.addEventListener('click', () => {
    modal.close();
  });

  confirmBtn.addEventListener('click', () => {
    if (!lastPrepared || lastPrepared.pointCount === 0) return;
    const xml = buildGpxXml(lastPrepared);
    downloadGpx(xml, 'trasa_export.gpx');
    modal.close();
  });
}
