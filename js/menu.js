import {
  SKINS, HAIR_COLORS, SHIRTS, PANTS, BUILDS, HAIR_STYLES, SHIRT_STYLES, ACCS,
  loadAppearance, saveAppearance, sanitizeApp,
} from './appearance.js';

/**
 * DOM-only menu controller: main menu, join form, lobby and pause screen.
 * All game / network decisions are delegated to the handlers object.
 */
export function createMenu(h) {
  const menuEl = document.getElementById('menu');
  const pauseEl = document.getElementById('pause');
  const hudEl = document.getElementById('hud');

  const screens = {
    main: document.getElementById('scr-main'),
    join: document.getElementById('scr-join'),
    lobby: document.getElementById('scr-lobby'),
    custom: document.getElementById('scr-custom'),
  };

  const nameInput = document.getElementById('playerName');
  const joinInput = document.getElementById('joinAddress');
  const joinError = document.getElementById('joinError');
  const connectBtn = document.getElementById('connectBtn');
  const addressEl = document.getElementById('hostAddress');
  const playerList = document.getElementById('playerList');
  const playerCount = document.getElementById('playerCount');
  const startBtn = document.getElementById('startGameBtn');
  const waitNote = document.getElementById('waitNote');
  const lobbyTitle = document.getElementById('lobbyTitle');
  const lobbySub = document.getElementById('lobbySub');
  const hostShare = document.getElementById('hostShare');
  const mainError = document.getElementById('mainError');  const joinBtn = document.querySelector('[data-action="join"]');

  // remember the player's name
  try {
    const saved = localStorage.getItem('northwind:name');
    if (saved) nameInput.value = saved;
  } catch { /* ignore */ }
  nameInput.addEventListener('input', () => {
    try { localStorage.setItem('northwind:name', nameInput.value.trim()); } catch { /* ignore */ }
  });

  // pre-fill the join box with this page's own address
  joinInput.value = location.host || `localhost:8123`;

  let isHost = false;
  let players = [];
  let busy = false;

  // ── character customiser ───────────────────────────────────
  let app = loadAppearance();

  const TAB_DEFS = [
    {
      id: 'looks',
      label: 'Looks',
      rows: [
        { field: 'skin', label: 'Skin', kind: 'swatch', items: SKINS.map((s, i) => ({ v: i, color: s.c })) },
        { field: 'build', label: 'Build', kind: 'chip', items: BUILDS.map((b, i) => ({ v: i, label: b.label })) },
      ],
    },
    {
      id: 'hair',
      label: 'Hair',
      rows: [
        { field: 'hair', label: 'Style', kind: 'chip', items: HAIR_STYLES.map((h, i) => ({ v: i, label: h.label })) },
        { field: 'hairColor', label: 'Colour', kind: 'swatch', items: HAIR_COLORS.map((h, i) => ({ v: i, color: h.c })) },
      ],
    },
    {
      id: 'outfit',
      label: 'Outfit',
      rows: [
        { field: 'shirt', label: 'Shirt', kind: 'swatch', items: SHIRTS.map((c, i) => ({ v: i, color: c })) },
        { field: 'shirtStyle', label: 'Style', kind: 'chip', items: SHIRT_STYLES.map((s, i) => ({ v: i, label: s.label })) },
        { field: 'pants', label: 'Trousers', kind: 'swatch', items: PANTS.map((c, i) => ({ v: i, color: c })) },
      ],
    },
    {
      id: 'extras',
      label: 'Extras',
      rows: [
        { field: 'acc', label: 'Accessory', kind: 'chip', items: ACCS.map((a, i) => ({ v: i, label: a.label })) },
      ],
    },
  ];

  const tabsEl = document.getElementById('customTabs');
  const bodyEl = document.getElementById('customBody');
  const mainSwatch = document.getElementById('mainSwatch');

  function buildCustomiser() {
    tabsEl.innerHTML = '';
    bodyEl.innerHTML = '';

    TAB_DEFS.forEach((tab, ti) => {
      const tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.dataset.tab = tab.id;
      tabBtn.textContent = tab.label;
      if (ti === 0) tabBtn.classList.add('active');
      tabsEl.appendChild(tabBtn);

      const panel = document.createElement('div');
      panel.className = 'tab-panel' + (ti === 0 ? ' active' : '');
      panel.dataset.panel = tab.id;

      for (const row of tab.rows) {
        const rowEl = document.createElement('div');
        rowEl.className = 'opt-row';

        const label = document.createElement('span');
        label.className = 'opt-label';
        label.textContent = row.label;
        rowEl.appendChild(label);

        const items = document.createElement('div');
        items.className = 'opt-items opt-' + row.kind;

        for (const item of row.items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.field = row.field;
          btn.dataset.value = String(item.v);
          btn.title = item.label || '';
          if (row.kind === 'swatch') {
            btn.className = 'swatch-opt';
            btn.style.background = item.color;
          } else {
            btn.className = 'chip-opt';
            btn.textContent = item.label;
          }
          items.appendChild(btn);
        }
        rowEl.appendChild(items);
        panel.appendChild(rowEl);
      }
      bodyEl.appendChild(panel);
    });

    syncCustomiser();
  }

  function syncCustomiser() {
    for (const btn of bodyEl.querySelectorAll('[data-field]')) {
      btn.classList.toggle('selected', Number(btn.dataset.value) === app[btn.dataset.field]);
    }
    if (mainSwatch) mainSwatch.style.background = SHIRTS[app.shirt];
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    for (const b of tabsEl.querySelectorAll('[data-tab]')) b.classList.toggle('active', b === btn);
    for (const p of bodyEl.querySelectorAll('[data-panel]')) {
      p.classList.toggle('active', p.dataset.panel === btn.dataset.tab);
    }
  });

  bodyEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-field]');
    if (!btn) return;
    app[btn.dataset.field] = Number(btn.dataset.value);
    app = sanitizeApp(app);
    syncCustomiser();
    saveAppearance(app);
    h.onAppearanceChanged(api.getApp());
  });

  const name = () => nameInput.value.trim() || 'Coworker';

  function show(which) {
    for (const [key, el] of Object.entries(screens)) {
      el.classList.toggle('active', key === which);
    }
  }

  function setBusy(on, label) {
    busy = on;
    connectBtn.disabled = on;
    connectBtn.textContent = on ? (label || 'Connecting…') : 'Connect';
    menuEl.classList.toggle('busy', on);
  }

  function renderPlayers() {
    playerCount.textContent = String(players.length);
    playerList.innerHTML = '';
    for (const p of players) {
      const li = document.createElement('li');
      li.className = 'player-row';
      const shirt = SHIRTS[(p.app && SHIRTS[p.app.shirt]) ? p.app.shirt : 0];
      li.innerHTML = `
        <span class="swatch" style="background:${shirt}"></span>
        <span class="pname">${escapeHtml(p.name)}</span>
        ${p.host ? '<span class="tag">Host</span>' : ''}
        ${p.role ? '<span class="tag role-tag">' + escapeHtml(p.role) + '</span>' : ''}
      `;
      playerList.appendChild(li);
    }
    if (!players.length) {
      playerList.innerHTML = '<li class="player-row empty">Nobody here yet…</li>';
    }
  }

  function renderAddresses(list) {
    const items = Array.isArray(list) && list.length ? list : [{ url: '—', voice: false }];
    addressEl.innerHTML = '';
    for (const item of items) {
      const url = typeof item === 'string' ? item : item.url;
      const voice = typeof item === 'object' && !!item.voice;

      const row = document.createElement('div');
      row.className = 'address-row';

      const code = document.createElement('code');
      code.textContent = url;

      if (voice) {
        const tag = document.createElement('span');
        tag.className = 'voice-tag';
        tag.textContent = 'voice';
        tag.title = 'Secure address — voice chat works here';
        row.append(code, tag);
      } else {
        row.append(code);
      }

      const btn = document.createElement('button');
      btn.className = 'btn tiny';
      btn.dataset.action = 'copy';
      btn.dataset.copy = url;
      btn.textContent = 'Copy';
      row.append(btn);

      addressEl.appendChild(row);
    }
  }

  // ── public api ────────────────────────────────────────────
  const api = {
    get busy() { return busy; },
    getName: name,

    openMain() {
      isHost = false;
      setBusy(false);
      joinError.textContent = '';
      mainError.textContent = '';
      pauseEl.classList.add('hidden');
      menuEl.classList.remove('closed');
      hudEl.classList.add('dim');
      show('main');
    },

    openJoin() {
      joinError.textContent = '';
      setBusy(false);
      show('join');
      setTimeout(() => joinInput.focus(), 60);
    },

    openCustom() {
      syncCustomiser();
      show('custom');
      menuEl.classList.remove('closed');
      pauseEl.classList.add('hidden');
      hudEl.classList.add('dim');
    },

    getApp() { return { ...app }; },

    get isCustomOpen() { return screens.custom.classList.contains('active'); },

    openLobby(opts) {
      isHost = !!opts.isHost;
      players = opts.players || [];
      renderAddresses(opts.addresses || (opts.address ? [opts.address] : []));
      hostShare.classList.toggle('hidden', !isHost);
      startBtn.classList.toggle('hidden', !isHost);
      waitNote.classList.toggle('hidden', isHost);
      lobbyTitle.textContent = isHost ? 'Your office is open' : "You're in";
      lobbySub.textContent = isHost
        ? 'Share the address below, then start when everyone has arrived.'
        : 'Waiting for the host to start the game…';
      setBusy(false);
      pauseEl.classList.add('hidden');
      menuEl.classList.remove('closed');
      hudEl.classList.add('dim');
      show('lobby');
      renderPlayers();
    },

    setPlayers(list) {
      players = list || [];
      if (screens.lobby.classList.contains('active')) renderPlayers();
    },

    setAddress(url) {
      if (url) renderAddresses([url]);
    },

    setJoinError(msg) {
      joinError.textContent = msg || '';
      setBusy(false);
      show('join');
    },

    setMainError(msg) {
      mainError.textContent = msg || '';
    },

    setConnecting(label) {
      setBusy(true, label);
    },

    close() {
      menuEl.classList.add('closed');
      hudEl.classList.remove('dim');
      setBusy(false);
    },

    openPause() {
      pauseEl.classList.remove('hidden');
    },

    closePause() {
      pauseEl.classList.add('hidden');
    },

    get pauseOpen() { return !pauseEl.classList.contains('hidden'); },
  };

  // ── wiring ────────────────────────────────────────────────
  const onClick = (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    switch (action) {
      case 'single':
        h.onSingle(name());
        break;
      case 'host':
        h.onHost(name());
        break;
      case 'join':
        api.openJoin();
        break;
      case 'customise':
        api.openCustom();
        break;
      case 'done':
        h.onCustomDone(api.getApp());
        api.openMain();
        break;
      case 'connect': {
        const addr = joinInput.value.trim();
        if (!addr) { joinError.textContent = 'Type the host address first.'; return; }
        joinError.textContent = '';
        h.onJoin(addr, name());
        break;
      }
      case 'back':
        if (screens.lobby.classList.contains('active')) h.onLeave();
        else api.openMain();
        break;
      case 'start':
        h.onStart();
        break;
      case 'leave':
        h.onLeave();
        break;
      case 'copy':
        h.onCopy(btn.dataset.copy || '');
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
        break;
      case 'resume':
        h.onResume();
        break;
      case 'quit':
        h.onQuit();
        break;
      default:
        break;
    }
  };

  menuEl.addEventListener('click', onClick);
  pauseEl.addEventListener('click', onClick);

  joinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      h.onJoin(joinInput.value.trim(), name());
    }
  });

  buildCustomiser();

  return api;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
