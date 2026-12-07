import { WORLD, buildOffice } from './office.js';
import {
  bakeWorld, drawPlayer, drawDoor, drawPrompt, drawHighlight, drawSteam, drawNameTag, drawTalking, drawUpgradeProps,
} from './art.js';
import { clamp, damp, dist, rectDist, rng, TAU, dampAngle } from './util.js';
import { Net, toWsUrl, wsUrlHere } from './net.js';
import { createMenu } from './menu.js';
import { initDesktop } from './desktop.js?v=2';
import { loadAppearance, sanitizeApp, shirtOf } from './appearance.js';
import { VoiceChat } from './voice.js';
import { GameSim, fmtMoney } from './sim.js';
import { SFX } from './audio.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: false });

const layout = buildOffice();
let baked = null;

// ── state ────────────────────────────────────────────────────
const STATE = { MENU: 'menu', LOBBY: 'lobby', PLAYING: 'playing', PAUSED: 'paused', DESKTOP: 'desktop' };
let state = STATE.MENU;

const player = {
  x: layout.spawn.x,
  y: layout.spawn.y,
  vx: 0, vy: 0,
  angle: -Math.PI / 2,
  walk: 0,
  run: 0,
  phase: 0,
  t: 0,
  seed: Math.random() * 10,
  app: loadAppearance(),
};

const cam = {
  x: player.x, y: player.y,
  zoom: 1,
  zoomTarget: 1,
  zoomLevel: 1,
};
let baseZoom = 1;
let zoomReady = false;
let view = { w: 0, h: 0, dpr: 1 };

// ── networking state ─────────────────────────────────────────
let net = null;
let online = false;
let myId = null;
let isHost = false;
let mySlot = 0;
let roomUrl = '';
let roomUrls = [];
let playersList = [];
const remote = new Map();
let stateTimer = 0;

// ── voice chat ───────────────────────────────────────────────
let voiceStatus = { state: 'idle', talking: false, mic: false, enabled: false };

function updateVoiceHud(next) {
  if (next) voiceStatus = next;
  const badge = document.getElementById('voiceBadge');
  const text = document.getElementById('voiceText');
  if (!badge || !text) return;

  if (!online) {
    badge.classList.add('hidden');
    return;
  }
  badge.classList.remove('hidden');

  let state = voiceStatus.state;
  if (state === 'ready' && voiceStatus.talking) state = 'talking';
  badge.dataset.state = state;

  switch (state) {
    case 'talking': text.textContent = 'Talking'; break;
    case 'ready': text.textContent = voiceStatus.mic ? 'Hold V to talk' : 'Listen only'; break;
    case 'requesting': text.textContent = 'Allow microphone…'; break;
    case 'denied': text.textContent = 'Mic blocked — listening only'; break;
    case 'no-mic': text.textContent = 'Voice needs https — listening only'; break;
    case 'unsupported': text.textContent = 'Voice not supported'; break;
    default: text.textContent = 'Voice';
  }
}

const voice = new VoiceChat({ onStatus: updateVoiceHud });
voice.setSender((m) => { if (net) net.send(m); });

// ── fictional scam-office simulation ─────────────────────────
const sim = new GameSim({
  online: false,
  sender: (m) => { if (net) net.send(m); },
});
let simTickId = null;
function startSimLoop() {
  if (simTickId) return;
  simTickId = setInterval(() => {
    if (!online) sim.act('tick', {});
  }, 2000);
}
function stopSimLoop() { if (simTickId) clearInterval(simTickId); simTickId = null; }
function sendSim(type, payload) {
  const res = sim.act(type, payload);
  if (res && !res.pending) {
    if (res.ok && res.msg) toast(res.msg, '?');
    else if (!res.ok && res.msg) toast(res.msg, '??');
  }
  return res;
}

let hudTick = 0;
let stepTimer = 0;
let lastSimLogT = 0;
let intentionalClose = false;
let reconnectTimer = null;
let reconnectTries = 0;
let lastJoin = null;
function updateHud() {
  hudTick += 0.12;
  if (hudTick < 0.12) return;
  hudTick = 0;

  const s = sim.state;
  const moneyEl = document.getElementById('moneyHud');
  const heatEl = document.getElementById('heatHud');
  const xpEl = document.getElementById('xpHud');
  const levelEl = document.getElementById('levelHud');
  const activeEl = document.getElementById('activeMissions');
  const availEl = document.getElementById('availableMissions');
  const logEl = document.getElementById('simLog');

  const t = fmtClock(clockMin);
  document.getElementById('clock').textContent = `${t.h}:${t.m}`;
  document.querySelector('.clock-row .am').textContent = t.ampm;
  document.getElementById('focusBar').style.width = meters.focus + '%';
  document.getElementById('waterBar').style.width = meters.water + '%';
  if (moneyEl) moneyEl.textContent = fmtMoney(s.money);
  if (heatEl) heatEl.textContent = Math.round(s.heat) + '%';
  if (xpEl) xpEl.textContent = 'XP ' + Math.round(s.xp);
  if (levelEl) levelEl.textContent = 'Lv ' + s.level;
  if (activeEl) activeEl.textContent = String(s.missions.filter(m => m.status === 'active').length);
  if (availEl) availEl.textContent = String(s.missions.filter(m => m.status === 'available').length);
  if (logEl) logEl.textContent = s.log[0]?.text || '';

  // mission timers
  const timersEl = document.getElementById('missionTimers');
  if (timersEl) {
    const active = s.missions.filter(m => m.status === 'active');
    if (!active.length) {
      timersEl.innerHTML = '<span class="sim-timer">No active missions</span>';
    } else {
      timersEl.innerHTML = active.map(m => {
        const left = m.acceptedAt ? Math.max(0, Math.ceil((m.time * 1000 - (Date.now() - m.acceptedAt)) / 1000)) : Math.ceil(m.time);
        const cls = left <= 10 ? 'danger' : left <= 25 ? 'warn' : '';
        const short = m.title.length > 22 ? m.title.slice(0, 22) + '?' : m.title;
        return '<span class="sim-timer ' + cls + '">' + short + ' ' + left + 's</span>';
      }).join('');
    }
  }

  // team objective / co-op status
  const objEl = document.getElementById('teamObjective');
  if (objEl) {
    const target = 1000 + (s.level - 1) * 500;
    const done = s.completed;
    const who = online ? (playersList.length + ' players') : 'solo';
    objEl.textContent = 'Earn $' + target + ' (' + who + ') | ' + done + ' done';
  }

  // event banner
  const evEl = document.getElementById('simEventBanner');
  const resolveBtn = document.getElementById('resolveEventBtn');
  if (evEl) {
    const ev = s.events && s.events[0];
    const activeEv = ev && !ev.resolved && (Date.now() - ev.at) < 45000 ? ev : null;
    if (activeEv) {
      evEl.classList.remove('hidden');
      evEl.textContent = '[!] ' + activeEv.title + ': ' + activeEv.text;
      if (resolveBtn) { resolveBtn.classList.remove('hidden'); resolveBtn.dataset.uid = activeEv.uid; resolveBtn.textContent = 'Resolve event (-cost)'; }
    } else {
      evEl.classList.add('hidden');
      evEl.textContent = '';
      if (resolveBtn) { resolveBtn.classList.add('hidden'); resolveBtn.dataset.uid = ''; }
    }
  }

  updateLobbySim();

  const top = s.log[0];
  if (top && top.t && top.t !== lastSimLogT) {
    if (lastSimLogT !== 0) { // skip initial load
      const msg = top.text || '';
      if (msg.includes('+$') || msg.includes('completed')) { toast(msg, '$'); SFX.cash(); }
      else if (msg.includes('Purchased')) { toast(msg, '[BUY]'); SFX.notify(); }
      else if (msg.includes('Level up')) { toast(msg, '[LVL]'); SFX.notify(); }
      else if (msg.includes('Event:')) { toast(msg, '[!]'); SFX.phone(); }
      else if (msg.includes('accepted mission')) { toast(msg, '[OK]'); SFX.click(); }
    }
    lastSimLogT = top.t;
  }
}

function syncVoicePeers() {
  if (!online || !voice.enabled) return;
  voice.setSelf(myId);
  voice.setPeers(playersList.map((p) => p.id));
}

// ── input ────────────────────────────────────────────────────
const keys = new Set();

window.addEventListener('keydown', (e) => {
  SFX.unlock();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();

  if (e.code === 'Escape') {
    if (state === STATE.DESKTOP) { desktop.close(); return; }
    if (state === STATE.PLAYING) {
      if (seatedSeat) { standUp(); return; }
      pauseGame();
      return;
    }
    if (state === STATE.PAUSED) { resumeGame(); return; }
    return;
  }

  if (state === STATE.DESKTOP) {
    // let the desktop/inputs handle keys; only intercept Escape/E and movement-to-stand
    if (e.code === 'KeyE' && !e.repeat) { e.preventDefault(); desktop.close(); return; }
    if (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code) && e.target === document.body) {
      standUp(); desktop.close();
      keys.add(e.code);
      return;
    }
    return; // don't feed keys into the game while using the PC
  }
  keys.add(e.code);
  if (e.code === 'KeyV' && online && !e.repeat) voice.setMic(true);
  if (e.code === 'KeyE' && state === STATE.PLAYING && !e.repeat) interact();
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyV') voice.setMic(false);
});
window.addEventListener('blur', () => {
  keys.clear();
  voice.setMic(false);
});

function isRunning() {
  return keys.has('ShiftLeft') || keys.has('ShiftRight');
}

function axis() {
  let dx = 0, dy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; }
  return { dx, dy };
}

// ── collision ────────────────────────────────────────────────
const HW = 11, HH = 8;
const doorSolid = { x: layout.door.x, y: layout.door.y, w: layout.door.w, h: layout.door.h, kind: 'door' };

function boxAt(x, y) {
  return { x: x - HW, y: y - HH, w: HW * 2, h: HH * 2 };
}

function collides(x, y, solids) {
  const b = boxAt(x, y);
  for (const s of solids) {
    if (b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y) return true;
  }
  return false;
}

function movePlayer(dx, dy, solids) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (!collides(player.x + sx, player.y, solids)) player.x += sx;
    if (!collides(player.x, player.y + sy, solids)) player.y += sy;
  }
}

// ── interaction ──────────────────────────────────────────────
let nearest = null;
let seatedSeat = null;
let desktop;

function seatById(id) {
  return (layout.seats || []).find((s) => s.id === id) || null;
}

function sitOn(seatId) {
  const seat = seatById(seatId);
  if (!seat || seatedSeat) return false;
  seatedSeat = seat;
  player.x = seat.x;
  player.y = seat.y;
  player.vx = 0;
  player.vy = 0;
  player.walk = 0;
  player.run = 0;
  player.seated = true;
  return true;
}

function standUp() {
  if (!seatedSeat) return;
  if (desktop && desktop.isOpen()) desktop.close();
  const seat = seatedSeat;
  seatedSeat = null;
  player.seated = false;

  const solids = layout.solids;
  const dirs = [Math.PI, Math.PI / 2, -Math.PI / 2, 0];
  outer:
  for (const rad of [46, 64, 84]) {
    for (const d of dirs) {
      const a = seat.angle + d;
      const nx = seat.x + Math.cos(a) * rad;
      const ny = seat.y + Math.sin(a) * rad;
      if (nx < 40 || nx > WORLD.w - 40 || ny < 44 || ny > WORLD.h - 44) continue;
      if (!collides(nx, ny, solids)) {
        player.x = nx;
        player.y = ny;
        break outer;
      }
    }
  }
}

const DESK_LINES = [
  'You reply to 14 emails. Two of them mattered.',
  'You move one cell in a spreadsheet. It felt important.',
  'You stare at a dashboard until the numbers blur.',
  'You rename a file to "final_FINAL_v3".',
  'You join a call that could have been an email.',
  'You write "per my last email" and delete it. Growth.',
];

function nearestInteractable() {
  let best = null, bestD = 52;
  for (const it of layout.interactables) {
    const d = rectDist(player.x, player.y, it);
    if (d < bestD) { best = it; bestD = d; }
  }
  return best;
}

function toast(text, ico = '•') {
  const wrap = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="ico">${ico}</span><span>${escapeHtml(text)}</span>`;
  wrap.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }, 3800);
  while (wrap.children.length > 3) wrap.firstChild.remove();
}

const meters = { focus: 72, water: 58 };

function interact() {
  if (seatedSeat) {
    if (seatedSeat.kind === 'desk') {
      if (desktop.isOpen()) desktop.close(); else desktop.open();
      return;
    }
    standUp();
    return;
  }

  const it = nearest;
    if (!it) return;
  if (it.action === 'desk') {
    if (sitOn(it.seatId)) {
      toast('You sit down at the PC. Double-click icons to use it. (E or Esc to stand up)', '???');
      desktop.open();
    }
    return;
  }
  if (it.action === 'sit') {
    if (sitOn(it.seatId)) {
      const seat = seatById(it.seatId);
      toast(seat?.msg || 'You sit down.', '🪑');
    }
    return;
  }

  let msg = it.label, ico = it.ico;

  switch (it.action) {
    case 'desk':
      msg = DESK_LINES[(Math.random() * DESK_LINES.length) | 0];
      ico = '🖥️';
      break;
    case 'coffee':
      meters.focus = clamp(meters.focus + 34, 0, 100);
      msg = 'Coffee acquired. Focus restored.';
      ico = '☕';
      break;
    case 'water':
      meters.water = clamp(meters.water + 40, 0, 100);
      msg = 'Hydrated. Very responsible of you.';
      ico = '💧';
      break;
    case 'fridge':
      msg = "One sad yogurt and someone else's lunch. You back away.";
      ico = '🧊';
      break;
    case 'snack':
      msg = 'A chocolate bar. 2.50, and a little dignity.';
      ico = '🍫';
      break;
    case 'board':
      msg = 'The whiteboard says "SYNERGY". Someone circled it twice.';
      ico = '📝';
      break;
    case 'printer':
      msg = 'PC LOAD LETTER. Not your problem today.';
      ico = '🖨️';
      break;
    case 'sink':
      msg = 'You rinse your mug. A small act of civilisation.';
      ico = '🫧';
      break;
    case 'microwave':
      msg = 'The microwave smells like last Tuesday.';
      ico = '🍱';
      break;
    case 'meeting':
      msg = 'You sit in the big chair. Nobody argues.';
      ico = '🪑';
      break;
    case 'sofa':
      msg = 'You close your eyes for exactly four seconds.';
      ico = '😴';
      break;
    case 'armchair':
      msg = 'The armchair hugs back.';
      ico = '🪑';
      break;
    case 'magazine':
      msg = 'A 2019 magazine about office ergonomics.';
      ico = '📖';
      break;
    case 'books':
      msg = 'Mostly binders full of printed emails.';
      ico = '📚';
      break;
    case 'meetingnotes':
      msg = 'The agenda: 1. Sync. 2. Align. 3. Schedule another meeting.';
      ico = '📝';
      break;
    case 'door':
      msg = "Locked. It's Monday. You live here now.";
      ico = '🚪';
      break;
  }
  toast(msg, ico);
}

// ── dust motes ───────────────────────────────────────────────
const motes = Array.from({ length: 26 }, (_, i) => {
  const r = rng(i * 97 + 5);
  return {
    x: 60 + r() * (WORLD.w - 120),
    y: 60 + r() * (WORLD.h - 120),
    ph: r() * TAU,
    sp: 0.2 + r() * 0.4,
    rad: 0.8 + r() * 1.4,
  };
});

// ── dust puffs kicked up while running ───────────────────────
const dust = [];
let dustTimer = 0;

function spawnDust(dt, sp) {
  dustTimer -= dt;
  if (dustTimer > 0) return;
  dustTimer = 0.085;
  for (let i = 0; i < 2; i++) {
    dust.push({
      x: player.x + (Math.random() - 0.5) * 12,
      y: player.y + 2 + (Math.random() - 0.5) * 5,
      vx: -player.vx * 0.14 + (Math.random() - 0.5) * 26,
      vy: -player.vy * 0.14 + (Math.random() - 0.5) * 26,
      life: 0,
      max: 0.42 + Math.random() * 0.3,
      r: 2.6 + Math.random() * 3,
    });
  }
  if (dust.length > 40) dust.splice(0, dust.length - 40);
}

function stepDust(dt) {
  for (let i = dust.length - 1; i >= 0; i--) {
    const d = dust[i];
    d.life += dt;
    if (d.life >= d.max) { dust.splice(i, 1); continue; }
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= 0.9;
    d.vy *= 0.9;
  }
}

// ── resize & zoom ────────────────────────────────────────────
function updateZoomTarget() {
  cam.zoomTarget = clamp(baseZoom * cam.zoomLevel, 0.4, 3.2);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  view.dpr = dpr;
  canvas.width = Math.floor(view.w * dpr);
  canvas.height = Math.floor(view.h * dpr);
  baseZoom = clamp(Math.min(view.w / 1100, view.h / 760), 0.9, 1.8);
  updateZoomTarget();
  if (!zoomReady) {
    cam.zoom = cam.zoomTarget;
    zoomReady = true;
  }
}
window.addEventListener('resize', resize);
resize();

let zoomBadgeTimer = null;
function flashZoom() {
  const badge = document.getElementById('zoomBadge');
  if (!badge) return;
  badge.textContent = '×' + cam.zoomTarget.toFixed(2);
  badge.classList.add('show');
  clearTimeout(zoomBadgeTimer);
  zoomBadgeTimer = setTimeout(() => badge.classList.remove('show'), 850);
}

window.addEventListener('wheel', (e) => {
  if (state !== STATE.PLAYING && state !== STATE.PAUSED) return;
  e.preventDefault();
  const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  const factor = Math.exp(-delta * 0.0014);
  const minLevel = 0.4 / baseZoom;
  const maxLevel = 3.2 / baseZoom;
  cam.zoomLevel = clamp(cam.zoomLevel * factor, minLevel, maxLevel);
  updateZoomTarget();
  flashZoom();
}, { passive: false });

// ── menu & game flow ─────────────────────────────────────────
const menu = createMenu({
  onSingle: () => startSingle(),
  onHost: (name) => hostGame(name),
  onJoin: (addr, name) => joinGame(addr, name),
  onStart: () => { if (net) net.send({ t: 'start' }); },
  onLeave: () => leaveToMenu(),
  onResume: () => resumeGame(),
  onQuit: () => leaveToMenu(),
  onCopy: (text) => { navigator.clipboard?.writeText(text).catch(() => {}); },
  onAppearanceChanged: (a) => { player.app = a; },
  onCustomDone: (a) => { player.app = a; },
});

desktop = initDesktop({
  onOpen() {
    if (state === STATE.PLAYING) { state = STATE.DESKTOP; keys.clear(); }
  },
  onClose() {
    if (state === STATE.DESKTOP) { state = STATE.PLAYING; keys.clear(); }
  },
  onLeave() {
    standUp();
  },
  sim,
  sendSim,
});

function startSingle() {
  intentionalClose = true;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  closeNet();
  online = false;
  sim.setOnline(false);
  myId = null;
  isHost = false;
  mySlot = 0;
  playersList = [];
  remote.clear();
  enterGame(false);
}

async function hostGame(name) {
  await connect({ asHost: true, name });
}

async function joinGame(addr, name) {
  await connect({ asHost: false, addr, name });
}

let pendingHost = false;

async function connect({ asHost, addr, name }) {
  closeNet();
  pendingHost = asHost;
  menu.setConnecting(asHost ? 'Opening office…' : 'Connecting…');
  voice.enable().then(() => { syncVoicePeers(); updateVoiceHud(); }).catch(() => {});

  const url = asHost ? wsUrlHere() : toWsUrl(addr, Number(location.port) || 8123);
  if (!url) {
    menu.setJoinError('That address does not look right.');
    return;
  }

  net = new Net();
  wireNet();

  try {
    await net.connect(url);
  } catch (err) {
    closeNet();
    if (asHost) {
      menu.openMain();
      menu.setMainError(`${err.message} Make sure the server is running (start.bat).`);
    } else {
      menu.setJoinError(`${err.message} Check the address and that the host is running.`);
    }
    return;
  }

  net.send({ t: asHost ? 'create' : 'join', name, app: player.app });
}

function wireNet() {
  net.on('room', (m) => {
    myId = m.you;
    const me = m.players.find((p) => p.id === m.you);
    isHost = !!me?.host;
    mySlot = me?.slot || 0;
    roomUrl = m.url || '';
    roomUrls = m.urls || (m.url ? [m.url] : []);
    playersList = m.players;
    online = true;
    sim.setOnline(true);
    if (m.sim) sim.applySnapshot(m.sim);
    state = STATE.LOBBY;
    syncVoicePeers();
    updateVoiceHud();
    menu.openLobby({ isHost, address: roomUrl, addresses: m.urls, players: m.players });
    updateNetBadge();
    updateLobbySim();
  });

  net.on('players', (m) => {
    playersList = m.players;
    const me = m.players.find((p) => p.id === myId);
    if (me) isHost = !!me.host;
    syncVoicePeers();
    menu.setPlayers(m.players);
    updateNetBadge();
    updateLobbySim();
  });

  net.on('rtc', (m) => { voice.handleSignal(m.from, m); });

  net.on('sim', (m) => {
    if (!online) return;
    sim.applySnapshot(m.state);
    updateLobbySim();
  });

  net.on('host', (m) => {
    isHost = m.id === myId;
    if (state === STATE.LOBBY) {
      menu.openLobby({ isHost, address: roomUrl, addresses: roomUrls, players: playersList });
    }
  });

  net.on('start', () => enterGame(true));

  net.on('s', (m) => applySnapshot(m.p));

  net.on('error', (m) => {
    const wasHost = pendingHost;
    closeNet();
    if (wasHost) {
      menu.openMain();
      menu.setMainError(m.msg);
    } else {
      menu.setJoinError(m.msg);
    }
  });

  net.on('closed', () => onNetClosed());
}

function onNetClosed() {
  const wasOnline = online;
  net = null;
  online = false;
  remote.clear();
  playersList = [];
  voice.leave();
  updateVoiceHud();
  document.getElementById('netBadge').classList.add('hidden');

  if (!wasOnline) return;

  state = STATE.MENU;
  menu.closePause();
  menu.openMain();
  menu.setMainError('Connection to the office was lost.');
}

function closeNet() {
  if (!net) return;
  net.dispose();
  net = null;
}

function leaveToMenu() {
  intentionalClose = true;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (net) net.send({ t: 'leave' });
  closeNet();
  online = false;
  sim.setOnline(false);
  myId = null;
  isHost = false;
  mySlot = 0;
  playersList = [];
  roomUrl = '';
  remote.clear();
  voice.leave();
  updateVoiceHud();
  state = STATE.MENU;
  stopSimLoop();
  menu.closePause();
  menu.openMain();
  document.getElementById('netBadge').classList.add('hidden');
}

function enterGame(onlineMode) {
  online = onlineMode;
  state = STATE.PLAYING;
  resetPlayer();
  remote.clear();
  stateTimer = 0;
  menu.close();
  menu.closePause();

  document.getElementById('hud').classList.remove('dim');
  document.getElementById('netBadge').classList.toggle('hidden', !onlineMode);
  updateNetBadge();

  startSimLoop();
  setTimeout(() => {
    toast(
      onlineMode
        ? 'Connected. The others are somewhere in the office.'
        : 'WASD to walk · Shift to run · scroll to zoom · E to interact',
      onlineMode ? '👥' : '👋',
    );
  }, 500);
}

function resetPlayer() {
  const slot = online ? mySlot : 0;
  player.x = layout.spawn.x + (((slot % 3) - 1) * 42);
  player.y = layout.spawn.y + Math.floor(slot / 3) * 38;
  player.vx = 0;
  player.vy = 0;
  player.angle = -Math.PI / 2;
  player.walk = 0;
  player.run = 0;
  player.app = sanitizeApp(player.app);
  seatedSeat = null;
  player.seated = false;
  cam.x = player.x;
  cam.y = player.y;
}

function pauseGame() {
  if (state !== STATE.PLAYING) return;
  state = STATE.PAUSED;
  keys.clear();
  menu.openPause();
}

function resumeGame() {
  if (state !== STATE.PAUSED) return;
  state = STATE.PLAYING;
  menu.closePause();
}

function updateNetBadge() {
  const el = document.getElementById('netCount');
  if (el) el.textContent = String(Math.max(1, playersList.length));
}

function updateLobbySim() {
  const s = sim.state;
  const lobbyMoney = document.getElementById('lobbyMoney');
  const lobbyHeat = document.getElementById('lobbyHeat');
  const lobbyLevel = document.getElementById('lobbyLevel');
  const lobbyXp = document.getElementById('lobbyXp');
  if (lobbyMoney) lobbyMoney.textContent = fmtMoney(s.money);
  if (lobbyHeat) lobbyHeat.textContent = Math.round(s.heat) + '%';
  if (lobbyLevel) lobbyLevel.textContent = 'Lv ' + s.level;
  if (lobbyXp) lobbyXp.textContent = 'XP ' + Math.round(s.xp);
}

// ── remote players ───────────────────────────────────────────
function applySnapshot(list) {
  const seen = new Set();
  for (const p of list) {
    if (p.i === myId) continue;
    seen.add(p.i);

    let r = remote.get(p.i);
    if (!r) {
      r = {
        id: p.i,
        x: p.x, y: p.y,
        tx: p.x, ty: p.y,
        angle: p.a ?? Math.PI / 2,
        ta: p.a ?? Math.PI / 2,
        walk: 0, run: 0,
        phase: 0,
        t: 0,
        seated: false,
        seed: (String(p.i).charCodeAt(1) || 0) * 0.7,
        app: null,
        name: '',
      };
      remote.set(p.i, r);
    }
    r.tx = p.x;
    r.ty = p.y;
    if (typeof p.a === 'number') r.ta = p.a;
    r.walk = p.w || 0;
    r.run = p.r || 0;
    r.seated = p.s === 1;
    r.talking = p.v === 1;

    const info = playersList.find((q) => q.id === p.i);
    if (info) {
      r.app = info.app || null;
      r.name = info.name;
    }
  }

  for (const id of [...remote.keys()]) if (!seen.has(id)) remote.delete(id);
}

// ── loop ─────────────────────────────────────────────────────
let last = performance.now();
let time = 0;
let clockMin = 9 * 60;
let menuT = 0;

function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 0.05);
  time += dt;
  step(dt);
  render();
  updateHud();
  requestAnimationFrame(frame);
}

function step(dt) {
  const playing = state === STATE.PLAYING;

  let dx = 0, dy = 0;
  if (playing) ({ dx, dy } = axis());

  // any movement input gets you out of the chair
  if (playing && seatedSeat && (dx || dy)) standUp();

  const locked = !!seatedSeat;
  const moving = !locked && (dx !== 0 || dy !== 0);
  const running = moving && isRunning();

  const speed = running ? 376 : 218;
  player.vx = damp(player.vx, moving ? dx * speed : 0, running ? 12 : 16, dt);
  player.vy = damp(player.vy, moving ? dy * speed : 0, running ? 12 : 16, dt);
  if (Math.abs(player.vx) < 1) player.vx = 0;
  if (Math.abs(player.vy) < 1) player.vy = 0;

  if (playing && !locked) {
    const solids = layout.solids;
    if (layout.door.open < 0.4) solids.push(doorSolid);
    movePlayer(player.vx * dt, player.vy * dt, solids);
    if (layout.door.open < 0.4) solids.pop();
  }

  player.x = clamp(player.x, 40, WORLD.w - 40);
  player.y = clamp(player.y, 44, WORLD.h - 44);

  const sp = Math.hypot(player.vx, player.vy);
  player.walk = damp(player.walk, sp > 12 ? 1 : 0, 10, dt);
  player.run = damp(player.run, running ? 1 : 0, 7, dt);
  player.t = time;
  player.seated = locked;
  if (locked) {
    player.angle = dampAngle(player.angle, seatedSeat.angle, 14, dt);
  } else if (sp > 6) {
    player.angle = dampAngle(player.angle, Math.atan2(player.vy, player.vx), 15, dt);
  }
  player.phase += dt * (2.0 + sp * 0.042) * (sp > 12 ? 1 : 0.32);

  // remote players ease towards their latest snapshot
  for (const r of remote.values()) {
    r.x = damp(r.x, r.tx, 14, dt);
    r.y = damp(r.y, r.ty, 14, dt);
    r.angle = dampAngle(r.angle ?? r.ta, r.ta, 16, dt);
    r.t = time;
    r.phase += dt * (r.walk > 0.12 ? 8 : 2);
  }

  // voice: quieter and duller the further away someone is
  if (online && voice.enabled) {
    const positions = new Map();
    for (const [id, r] of remote) positions.set(id, { x: r.x, y: r.y });
    voice.updateProximity(player.x, player.y, positions, state === STATE.PLAYING);
  }

  // the meeting-room door watches everybody
  let nearDoor = playing
    && dist(player.x, player.y, layout.door.cx, layout.door.cy) < 122;
  if (!nearDoor) {
    for (const r of remote.values()) {
      if (dist(r.x, r.y, layout.door.cx, layout.door.cy) < 122) { nearDoor = true; break; }
    }
  }
  layout.door.target = nearDoor ? 1 : 0;
  layout.door.open = damp(layout.door.open, layout.door.target, 11, dt);

  // camera
  if (playing || state === STATE.PAUSED) {
    cam.x = damp(cam.x, player.x + player.vx * 0.085, 8, dt);
    cam.y = damp(cam.y, player.y - 6 + player.vy * 0.085, 8, dt);
    cam.zoom = damp(cam.zoom, cam.zoomTarget, 13, dt);
  } else {
    menuT += dt;
    cam.x = WORLD.w / 2 + Math.sin(menuT * 0.07) * 270;
    cam.y = WORLD.h / 2 + Math.cos(menuT * 0.05) * 150;
    cam.zoom = damp(cam.zoom, Math.min(baseZoom * 0.62, 0.72), 2.2, dt);
  }

  nearest = playing ? nearestInteractable() : null;

  // network tick
  if (online && net && (playing || state === STATE.PAUSED)) {
    stateTimer += dt;
    if (stateTimer >= 0.05) {
      stateTimer = 0;
      net.send({
        t: 'state',
        x: Math.round(player.x),
        y: Math.round(player.y),
        a: Math.round(player.angle * 100) / 100,
        s: player.seated ? 1 : 0,
        v: voice.talking ? 1 : 0,
        w: Number(player.walk.toFixed(2)),
        r: Number(player.run.toFixed(2)),
      });
    }
  }

  if (playing) {
    const focusDrain = sim.state.inventory.includes('coffee2') ? 0.35 : 0.55;
    meters.focus = clamp(meters.focus - dt * focusDrain, 0, 100);
    meters.water = clamp(meters.water - dt * 0.75, 0, 100);
    clockMin += dt * 0.9;
    if (clockMin > 1440) clockMin -= 1440;
    if (player.run > 0.45 && sp > 140) spawnDust(dt, sp);
    if (sp > 30) { stepTimer -= dt; if (stepTimer <= 0) { SFX.step(); stepTimer = player.run > 0.45 ? 0.28 : 0.42; } } else { stepTimer = 0; }
  }
  stepDust(dt);
}

function fmtClock(mins) {
  const h = Math.floor(mins / 60) % 24;
  const m = Math.floor(mins % 60);
  const ampm = h >= 12 ? 'PM' : 'AM';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return { h: String(h12).padStart(2, '0'), m: String(m).padStart(2, '0'), ampm };
}



function render() {
  const { dpr, w, h } = view;
  const zoom = cam.zoom;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#17140f';
  ctx.fillRect(0, 0, w, h);

  const halfW = w / (2 * zoom);
  const halfH = h / (2 * zoom);
  let cx = cam.x, cy = cam.y;
  cx = WORLD.w > halfW * 2 ? clamp(cx, halfW, WORLD.w - halfW) : WORLD.w / 2;
  cy = WORLD.h > halfH * 2 ? clamp(cy, halfH, WORLD.h - halfH) : WORLD.h / 2;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);

  ctx.drawImage(baked, 0, 0, WORLD.w, WORLD.h);

  const cm = layout.items.find((i) => i.type === 'coffeemachine');
  if (cm) drawSteam(ctx, cm.x + cm.w / 2, cm.y + cm.h - 40, time);

  drawDoor(ctx, layout.door);
  drawUpgradeProps(ctx, sim.state.inventory, time * 1000);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of motes) {
    const yy = m.y + Math.sin(time * m.sp + m.ph) * 14;
    const xx = m.x + Math.cos(time * m.sp * 0.7 + m.ph) * 10;
    ctx.globalAlpha = 0.10 + Math.sin(time * m.sp * 2 + m.ph) * 0.05;
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath();
    ctx.arc(xx, yy, m.rad, 0, TAU);
    ctx.fill();
  }
  // day/night overlay
  const hr = (clockMin / 60) % 24;
  let night = 0;
  if (hr >= 19) night = Math.min(0.35, (hr - 19) * 0.08);
  if (hr >= 22 || hr < 5) night = 0.35;
  if (hr >= 5 && hr < 7) night = Math.max(0, 0.35 - (hr - 5) * 0.18);
  if (night > 0) {
    ctx.fillStyle = 'rgba(20, 30, 60, ' + night.toFixed(3) + ')';
    ctx.fillRect(cx - halfW - 10, cy - halfH - 10, halfW * 2 + 20, halfH * 2 + 20);
  }

  ctx.restore();

  // dust kicked up by running
  for (const d of dust) {
    const k = 1 - d.life / d.max;
    ctx.globalAlpha = k * 0.30;
    ctx.fillStyle = '#e2d7c2';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r * (1 + (1 - k) * 0.9), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (state === STATE.PLAYING && nearest && !seatedSeat) drawHighlight(ctx, nearest, time);

  // everybody, sorted so the one lower on screen is drawn on top
  const actors = [player];
  for (const r of remote.values()) actors.push(r);
  actors.sort((a, b) => a.y - b.y);

  const inv = 1 / zoom;
  for (const a of actors) {
    drawPlayer(ctx, a);
    if (a !== player) {
      drawNameTag(ctx, a.x, a.y - 58 - 10 * inv, a.name, shirtOf(a.app), inv);
      if (a.talking) drawTalking(ctx, a.x + 16, a.y - 66 * inv, time, inv);
    }
  }

  if (state === STATE.PLAYING) {
    if (seatedSeat) {
      const label = seatedSeat.kind === 'desk'
        ? (desktop && desktop.isOpen() ? 'Leave desk' : 'Use computer')
        : 'Stand up';
      drawPrompt(ctx, player.x, player.y - 58 - 16 * inv, label, time, inv);
    } else if (nearest) {
      drawPrompt(ctx, player.x, player.y - 58 - 16 * inv, nearest.label, time, inv);
    }
  }

  ctx.restore();

  if (menu.isCustomOpen) renderPreview();
}

// ── character preview ────────────────────────────────────────
let previewCv = null;
let previewCtx = null;

function renderPreview() {
  if (!previewCv) previewCv = document.getElementById('preview');
  if (!previewCv) return;
  if (!previewCtx) previewCtx = previewCv.getContext('2d');

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = previewCv.clientWidth || 240;
  const h = previewCv.clientHeight || 300;
  if (previewCv.width !== Math.round(w * dpr) || previewCv.height !== Math.round(h * dpr)) {
    previewCv.width = Math.round(w * dpr);
    previewCv.height = Math.round(h * dpr);
  }

  const g = previewCtx;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const glow = g.createRadialGradient(w / 2, h * 0.52, 8, w / 2, h * 0.52, h * 0.66);
  glow.addColorStop(0, 'rgba(255, 214, 150, 0.13)');
  glow.addColorStop(1, 'rgba(255, 214, 150, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  g.save();
  g.globalAlpha = 0.45;
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath();
  g.ellipse(w / 2, h * 0.845, 52, 13, 0, 0, TAU);
  g.fill();
  g.restore();

  g.save();
  g.translate(w / 2, h * 0.845);
  g.scale(3.5, 3.5);
  drawPlayer(g, {
    x: 0,
    y: 0,
    angle: Math.PI / 2 + Math.sin(time * 0.5) * 0.34,
    walk: 0,
    run: 0,
    phase: 0,
    t: time,
    seed: 0.4,
    app: menu.getApp(),
  });
  g.restore();
}

// ── boot ─────────────────────────────────────────────────────
let _resolveWired = false; // resolveEventBtn wired
function wireResolveEventBtn() {
  if (_resolveWired) return;
  const btn = document.getElementById('resolveEventBtn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const uid = btn.dataset.uid;
    if (uid) sendSim('resolveEvent', { uid });
  });
  _resolveWired = true;
}
function boot() {
  wireResolveEventBtn();
  baked = bakeWorld(layout);
  requestAnimationFrame((t) => {
    last = t;
    requestAnimationFrame(frame);
  });
}

requestAnimationFrame(() => setTimeout(boot, 30));
setInterval(updateHud, 120);

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// debug handle
window.__office = {
  player, cam, layout, meters, remote, voice, sim,
  get state() { return state; },
  get net() { return net; },
  get players() { return playersList; },
  get myId() { return myId; },
};
