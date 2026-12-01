import { formatDateTimeShort } from '../utils/format.js';

export function renderEventsList(eventsData, checkedEvents, isFog, { onToggleEvent, onToggleAll }) {
  const container = document.getElementById('eventsList');
  container.innerHTML = '';

  const names = Object.keys(eventsData);
  if (names.length === 0) {
    container.innerHTML = '<i>Žádné události</i>';
    return;
  }

  const selectAllLabel = document.createElement('label');
  selectAllLabel.className = 'checkbox-row events-select-all';
  if (isFog) selectAllLabel.classList.add('disabled-row');

  const selectAllCb = document.createElement('input');
  selectAllCb.type = 'checkbox';
  selectAllCb.id = 'selectAllEvents';
  selectAllCb.disabled = isFog;
  selectAllCb.checked = names.every(n => checkedEvents.has(n));

  const selectAllSpan = document.createElement('span');
  selectAllSpan.textContent = 'Vybrat vše';

  selectAllLabel.appendChild(selectAllCb);
  selectAllLabel.appendChild(selectAllSpan);
  container.appendChild(selectAllLabel);

  const itemCheckboxes = [];

  selectAllCb.addEventListener('change', () => {
    const checked = selectAllCb.checked;
    for (let i = 0; i < itemCheckboxes.length; i++) {
      itemCheckboxes[i].checked = checked;
    }
    onToggleAll(names, checked);
  });

  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const ev = eventsData[name];

    const itemDiv = document.createElement('div');
    itemDiv.className = 'event-item';
    itemDiv.style.borderLeftColor = ev.color;
    if (isFog) itemDiv.classList.add('disabled-row');

    const label = document.createElement('label');
    label.className = 'checkbox-row';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.disabled = isFog;
    cb.checked = checkedEvents.has(name);
    itemCheckboxes.push(cb);

    cb.addEventListener('change', () => {
      onToggleEvent(name, cb.checked);
      selectAllCb.checked = itemCheckboxes.every(c => c.checked);
    });

    const nameSpan = document.createElement('span');
    nameSpan.textContent = name;

    label.appendChild(cb);
    label.appendChild(nameSpan);

    const timeDiv = document.createElement('div');
    timeDiv.className = 'event-time';
    timeDiv.textContent = `${formatDateTimeShort(ev.startTime)} – ${formatDateTimeShort(ev.endTime)}`;

    itemDiv.appendChild(label);
    itemDiv.appendChild(timeDiv);
    container.appendChild(itemDiv);
  }
}
