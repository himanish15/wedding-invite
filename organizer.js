const refresh = document.querySelector('#refresh');
const status = document.querySelector('#loading-status');
const dashboard = document.querySelector('#rsvp-dashboard');
const search = document.querySelector('#guest-search');
const attendance = document.querySelector('#attendance-filter');
const eventFilter = document.querySelector('#event-filter');
const guestCount = document.querySelector('#guest-count');
const tableView = document.querySelector('#guest-table-view');
const tbody = document.querySelector('#guest-rows');
const backend = document.body.dataset.organizerBackend;
const actions = document.querySelector('#organizer-actions');
const download = document.querySelector('#download-csv');
const unlock = document.querySelector('#dashboard-unlock');
const linkInput = document.querySelector('#private-dashboard-link');
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

let guests = [];
let eventNames = {};
let credential;
let refreshTimer;
let lastReplyPayload;
const refreshIntervalMs = 15_000;
const organizerSessionKey = 'himanish-rsvp-organizer';

function showTotals(selector, items) {
  const container = document.querySelector(selector);
  container.replaceChildren(...items.map(([label, value]) => {
    const item = document.createElement('div');
    const title = document.createElement('dt');
    const total = document.createElement('dd');
    title.textContent = label;
    total.textContent = value;
    item.append(title, total);
    return item;
  }));
}

function renderGuests() {
  const query = search.value.trim().toLowerCase();
  const phoneQuery = /^[+0-9().\s-]+$/.test(query) ? query.replace(/\D/g, '') : '';
  const filtered = guests.filter((guest) =>
    (!query || guest.name.toLowerCase().includes(query) ||
      (phoneQuery && guest.phone?.replace(/\D/g, '').includes(phoneQuery))) &&
    (!attendance.value || guest.attendance === attendance.value) &&
    (!eventFilter.value || guest.events.includes(eventFilter.value)),
  );
  guestCount.textContent = filtered.length === 0
    ? (guests.length === 0 ? 'No replies yet.' : 'No replies match these filters.')
    : `Showing ${filtered.length} of ${guests.length} replies.`;
  tableView.hidden = filtered.length === 0;

  tbody.replaceChildren(...filtered.map((guest) => {
    const row = document.createElement('tr');
    const name = document.createElement('strong');
    const contact = document.createElement('span');
    name.textContent = guest.name;
    contact.textContent = guest.phone;
    contact.className = 'guest-contact';
    row.insertCell().append(name, contact);
    row.insertCell().textContent = guest.attendance === 'yes' ? 'Attending' : 'Declined';
    row.insertCell().textContent = guest.partySize;
    row.insertCell().textContent = guest.events.map((key) => eventNames[key]).join(', ') || '—';
    row.insertCell().textContent = dateFormat.format(new Date(guest.submittedAt));
    return row;
  }));
}

function organizerRequest(resource, token) {
  if (!backend) return fetch('/organizer/' + resource, { cache: 'no-store' });
  return fetch(backend + '/organizer/api/' + resource, {
    headers: token ? { 'X-Organizer-Key': token } : {},
    credentials: 'omit',
    cache: 'no-store',
  });
}

function rememberAdminKey(key) {
  try {
    if (key) sessionStorage.setItem(organizerSessionKey, key);
    else sessionStorage.removeItem(organizerSessionKey);
  } catch {
    // The current page can still use its key when browser storage is unavailable.
  }
}

function keyFromLink(value) {
  const input = value.trim();
  if (/^[A-Za-z0-9_-]{43}$/.test(input)) return input;
  try {
    const hash = input.startsWith('#') ? input : new URL(input).hash;
    return decodeURIComponent(hash).match(/^#key=([A-Za-z0-9_-]{43})$/)?.[1];
  } catch {
    // The text was not a usable dashboard link.
  }
}

function readAdminKey() {
  const hash = location.hash;
  if (hash) {
    history.replaceState(null, '', location.pathname + location.search);
    return keyFromLink(hash);
  }
  try {
    const stored = sessionStorage.getItem(organizerSessionKey) ?? '';
    if (/^[A-Za-z0-9_-]{43}$/.test(stored)) return stored;
  } catch {
    // Opening the original admin link works without tab storage.
  }
}

function lockDashboard(message) {
  clearInterval(refreshTimer);
  refreshTimer = undefined;
  rememberAdminKey();
  credential = undefined;
  lastReplyPayload = undefined;
  guests = [];
  eventNames = {};
  tbody.replaceChildren();
  showTotals('#rsvp-totals', []);
  showTotals('#event-totals', []);
  search.value = '';
  attendance.value = '';
  eventFilter.replaceChildren(new Option('All events', ''));
  dashboard.hidden = true;
  actions.hidden = true;
  unlock.hidden = false;
  status.textContent = message;
}

function handleLinkError(response) {
  if (!backend || ![401, 403].includes(response.status)) return false;
  lockDashboard('This private link did not unlock the dashboard. Check the full link and try again.');
  return true;
}

async function downloadCsv() {
  const token = credential;
  download.disabled = true;
  try {
    const response = await organizerRequest('guests.csv', token);
    if (token !== credential || handleLinkError(response)) return;
    if (!response.ok) throw new Error('CSV unavailable');
    const blob = await response.blob();
    if (token !== credential) return;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'himanish-rsvps.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    if (token === credential) status.textContent = 'The CSV could not be downloaded. Please try again.';
  } finally {
    download.disabled = false;
  }
}

async function loadReplies(automatic = false) {
  if (refresh.disabled || (backend && !credential)) return;

  const token = credential;
  refresh.disabled = true;
  if (!automatic) status.textContent = 'Loading replies…';
  try {
    const response = await organizerRequest('data', token);
    if (token !== credential || handleLinkError(response)) return;
    if (!response.ok || response.redirected) throw new Error('Unable to load replies');
    const payload = await response.text();
    if (token !== credential) return;
    if (payload === lastReplyPayload) {
      status.textContent = '';
      return;
    }
    ({ guests, eventNames } = JSON.parse(payload));
    lastReplyPayload = payload;
    if (actions) actions.hidden = false;

    const attending = guests.filter((guest) => guest.attendance === 'yes');
    showTotals('#rsvp-totals', [
      ['Guests attending', attending.reduce((total, guest) => total + guest.partySize, 0)],
      ['Accepted replies', attending.length],
      ['Declined replies', guests.length - attending.length],
      ['Total replies', guests.length],
    ]);
    showTotals('#event-totals', Object.entries(eventNames).map(([key, label]) => [
      label,
      attending.reduce((total, guest) => total + (guest.events.includes(key) ? guest.partySize : 0), 0),
    ]));

    const selectedEvent = eventFilter.value;
    eventFilter.replaceChildren(new Option('All events', ''), ...Object.entries(eventNames)
      .map(([key, label]) => new Option(label, key)));
    eventFilter.value = Object.hasOwn(eventNames, selectedEvent) ? selectedEvent : '';
    renderGuests();
    dashboard.hidden = false;
    status.textContent = '';
  } catch {
    if (token === credential) {
      status.textContent = backend
        ? 'Could not update replies. The dashboard will retry automatically.'
        : 'Could not load replies. Please try again.';
    }
  } finally {
    refresh.disabled = false;
    if (backend && credential && token !== credential) loadReplies();
  }
}

function refreshVisibleDashboard() {
  if (!document.hidden) loadReplies(true);
}

refresh.addEventListener('click', () => loadReplies());
search.addEventListener('input', renderGuests);
attendance.addEventListener('change', renderGuests);
eventFilter.addEventListener('change', renderGuests);
function openAdminDashboard(token) {
  if (!token) {
    lockDashboard('Open or paste the private dashboard link shared by the wedding organizers.');
    return;
  }

  if (credential && credential !== token) lockDashboard('Opening the dashboard…');
  credential = token;
  rememberAdminKey(token);
  unlock.hidden = true;
  loadReplies();
  if (refreshTimer === undefined) {
    refreshTimer = setInterval(refreshVisibleDashboard, refreshIntervalMs);
  }
}

if (backend) {
  download.addEventListener('click', downloadCsv);
  document.querySelector('#pages-lock').addEventListener('click', () => {
    lockDashboard('Dashboard locked. Open or paste your private dashboard link to continue.');
  });
  unlock.addEventListener('submit', (event) => {
    event.preventDefault();
    const token = keyFromLink(linkInput.value);
    if (!token) {
      status.textContent = 'Paste the full dashboard link, including the part after #.';
      linkInput.focus();
      return;
    }
    linkInput.value = '';
    openAdminDashboard(token);
  });
  document.addEventListener('visibilitychange', refreshVisibleDashboard);
  window.addEventListener('hashchange', () => openAdminDashboard(readAdminKey()));
  openAdminDashboard(readAdminKey());
} else {
  loadReplies();
}
