import { COLORS, glyph, isColor } from '/charcodes.js';

const $ = (id) => document.getElementById(id);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.error ?? `Request failed (${res.status})`;
    throw new Error(data.hint ? `${message} ${data.hint}` : message);
  }
  return data;
}

function showStatus(text, ok) {
  const el = $('message-status');
  el.textContent = text;
  el.className = `status ${ok ? 'ok' : 'bad'}`;
  el.hidden = false;
  setTimeout(() => (el.hidden = true), 5000);
}

function renderBirthdays(birthdays) {
  $('birthday-list').replaceChildren(
    ...birthdays.map((b) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = b.name;

      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = `${b.day} ${MONTHS[b.month - 1]}${b.birth_year ? ` · ${b.birth_year}` : ''}`;

      const remove = document.createElement('button');
      remove.textContent = '×';
      remove.title = `Remove ${b.name}`;
      remove.onclick = async () => {
        await api(`/birthdays/${b.id}`, { method: 'DELETE' });
        load();
      };

      li.append(label, meta, remove);
      return li;
    }),
  );
}

function renderMessages(messages) {
  $('message-list').replaceChildren(
    ...messages.map((m) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = m.text.replace(/\n/g, ' · ');

      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = m.status === 'sent' ? '✓' : m.status === 'failed' ? '✗' : '…';
      if (m.error) meta.title = m.error;

      li.append(text, meta);
      return li;
    }),
  );
}

/**
 * Draw the board's current contents as a grid of split-flap tiles. Colour
 * chips (codes 63-71) render as a filled tile; everything else as a glyph.
 */
function renderBoard(layout, model) {
  const board = $('board');
  board.style.setProperty('--cols', layout[0]?.length ?? 0);

  const tiles = layout.flatMap((row) =>
    row.map((code) => {
      const tile = document.createElement('span');
      tile.className = 'tile';
      if (isColor(code)) {
        tile.classList.add('chip');
        tile.style.background = COLORS[code];
      } else {
        tile.textContent = glyph(code, model);
      }
      return tile;
    }),
  );
  board.replaceChildren(...tiles);
}

const BOARD_POLL_MS = 30_000;
const MAX_CONSECUTIVE_FAILURES = 3;

let pollTimer = null;
let failures = 0;

async function loadBoard() {
  const status = $('board-status');
  try {
    const { layout, model } = await api('/current');
    renderBoard(layout, model);
    failures = 0;
    status.textContent = `Live · ${new Date().toLocaleTimeString()}`;
  } catch (e) {
    failures += 1;
    status.textContent = e.message;
    // A token without Read permission fails identically forever. Back off
    // rather than hammering the endpoint every 30s for as long as the tab
    // stays open; the refresh button still works.
    if (failures >= MAX_CONSECUTIVE_FAILURES) {
      stopPolling();
      status.textContent = `${e.message} — auto-refresh paused.`;
    }
  }
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

function startPolling() {
  stopPolling();
  failures = 0;
  pollTimer = setInterval(loadBoard, BOARD_POLL_MS);
}

// Polling a hidden tab burns requests for something nobody is looking at.
// Pause on hide, and catch up immediately on return rather than waiting out
// the remaining interval.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopPolling();
  } else if (!$('main').hidden) {
    loadBoard();
    startPolling();
  }
});

async function load() {
  const { birthdays, messages } = await api('/state');
  renderBirthdays(birthdays);
  renderMessages(messages);
  loadBoard();
}

/** Size the composer to the actual board rather than assuming 6x22. */
async function applyGeometry() {
  try {
    const { rows, capacity } = await api('/geometry');
    $('message').maxLength = capacity;
    $('message').rows = rows;
    $('capacity').textContent = capacity;
  } catch {
    // Non-fatal: the defaults in the markup still work.
  }
}

function showApp() {
  $('login').hidden = true;
  $('main').hidden = false;
  applyGeometry();
  load();
  startPolling();
}

$('login-form').onsubmit = async (e) => {
  e.preventDefault();
  const err = $('login-error');
  err.hidden = true;
  try {
    await api('/login', {
      method: 'POST',
      body: JSON.stringify({ password: $('password').value }),
    });
    $('password').value = '';
    showApp();
  } catch (e) {
    err.textContent = e.message;
    err.hidden = false;
  }
};

$('message').oninput = (e) => {
  $('count').textContent = e.target.value.length;
};

$('message-form').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('message').value;
  try {
    await api('/messages', { method: 'POST', body: JSON.stringify({ text }) });
    $('message').value = '';
    $('count').textContent = '0';
    showStatus('Sent to the board', true);
  } catch (e) {
    showStatus(e.message, false);
  }
  load();
};

// Manual refresh doubles as "exit preview", and restarts a poller that was
// stopped by either a preview or repeated read failures.
$('refresh-btn').onclick = () => {
  loadBoard().then(() => {
    if (!pollTimer && !failures) startPolling();
  });
};

// Show the forecast in the board view rather than as text in the composer:
// the colour stripes are the point, and they have no textual form. Pauses
// polling so a live refresh doesn't wipe the preview mid-look.
$('weather-btn').onclick = async () => {
  try {
    const { layout, model } = await api('/preview/weather');
    stopPolling();
    renderBoard(layout, model);
    $('board-status').textContent = 'Preview · not sent — Refresh to go live';
  } catch (e) {
    showStatus(e.message, false);
  }
};

$('birthday-form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api('/birthdays', {
      method: 'POST',
      body: JSON.stringify({
        name: $('bd-name').value,
        day: Number($('bd-day').value),
        month: Number($('bd-month').value),
        birth_year: $('bd-year').value ? Number($('bd-year').value) : null,
      }),
    });
    e.target.reset();
    load();
  } catch (e) {
    showStatus(e.message, false);
  }
};

// Probe the session cookie: /state answers 401 when we need the password.
try {
  await api('/state');
  showApp();
} catch {
  $('login').hidden = false;
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
