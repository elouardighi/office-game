#!/usr/bin/env node
/**
 * Northwind Office â€” tiny static + WebSocket game server.
 *
 * No dependencies: it serves the game files and speaks just enough
 * WebSocket (RFC 6455) to sync player positions between browsers.
 *
 *   node server/server.js [--port 8123]
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { ensureCert, PFX_PATH, PFX_PASS } = require('./cert');
const { simApply, simTick, simMaybeSpawn, simDefault } = require('./sim.cjs');

// â”€â”€ config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const ROOT = path.resolve(__dirname, '..');
const argPort = (() => {
  const i = process.argv.indexOf('--port');
  return i >= 0 ? process.argv[i + 1] : null;
})();
const PORT = Number(process.env.PORT || argPort || 8123);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443);
let secureServer = null;
const MAX_PLAYERS = 8;
const TICK_MS = 50;          // 20 snapshots / second
const PING_MS = 20000;
const DEAD_MS = 50000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

// â”€â”€ static files â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function handleRequest(req, res) {
  let rel;
  try {
    rel = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400); res.end('Bad request'); return;
  }
  if (rel === '/' || rel === '') rel = '/index.html';

  const file = path.join(ROOT, path.normalize(rel));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 â€” not found: ' + rel);
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

// â”€â”€ websocket plumbing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const clients = new Map(); // id -> client
let nextId = 1;

function wsAccept(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

function makeFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuffer]);
}

function sendRaw(client, text) {
  if (client.dead) return;
  try { client.socket.write(makeFrame(0x1, Buffer.from(text))); } catch { /* ignore */ }
}

function send(client, obj) { sendRaw(client, JSON.stringify(obj)); }

function broadcastRoom(room, obj) {
  const text = JSON.stringify(obj);
  for (const p of room.players.values()) sendRaw(p.client, text);
}

function handleUpgrade(req, socket) {
  const url = (req.url || '').split('?')[0];
  const key = req.headers['sec-websocket-key'];
  if (url !== '/ws' || !key) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${wsAccept(key)}\r\n\r\n`,
  );
  socket.setNoDelay(true);

  const client = {
    id: 'p' + nextId++,
    socket,
    buffer: Buffer.alloc(0),
    dead: false,
    lastPong: Date.now(),
  };
  clients.set(client.id, client);

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    drainFrames(client);
  });
  socket.on('error', () => cleanup(client));
  socket.on('close', () => cleanup(client));
}

function drainFrames(client) {
  let buf = client.buffer;

  for (;;) {
    if (buf.length < 2) break;
    const b0 = buf[0];
    const b1 = buf[1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let off = 2;

    if (len === 126) {
      if (buf.length < 4) break;
      len = buf.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      if (buf.length < 10) break;
      len = Number(buf.readBigUInt64BE(2));
      off = 10;
    }

    const maskLen = masked ? 4 : 0;
    if (buf.length < off + maskLen + len) break;

    let payload = buf.subarray(off + maskLen, off + maskLen + len);
    if (masked) {
      const mask = buf.subarray(off, off + 4);
      const out = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
      payload = out;
    }
    buf = buf.subarray(off + maskLen + len);

    if (opcode === 0x8) { cleanup(client); return; }
    if (opcode === 0x9) { // ping â†’ pong
      try { client.socket.write(makeFrame(0xA, payload)); } catch { /* ignore */ }
      continue;
    }
    if (opcode === 0xA) { client.lastPong = Date.now(); continue; }
    if (opcode === 0x1) {
      let msg;
      try { msg = JSON.parse(payload.toString('utf8')); } catch { continue; }
      if (msg && typeof msg.t === 'string') handleMessage(client, msg);
    }
  }

  client.buffer = buf;
}

function cleanup(client) {
  if (client.dead) return;
  client.dead = true;
  clients.delete(client.id);
  try { client.socket.destroy(); } catch { /* ignore */ }

  const room = rooms.get(client.roomId);
  if (!room) return;
  room.players.delete(client.id);

  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === client.id) {
    room.hostId = room.players.keys().next().value;
    broadcastRoom(room, { t: 'host', id: room.hostId });
  }
  broadcastPlayers(room);
}

// â”€â”€ rooms â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const rooms = new Map();

const NAMES = ['Alex', 'Sam', 'Jordan', 'Riley', 'Casey', 'Morgan', 'Taylor', 'Quinn'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
  } while (rooms.has(code));
  return code;
}

function playerInfo(p, room) {
  return {
    id: p.client.id,
    name: p.name,
    color: p.color,
    slot: p.slot,
    host: room.hostId === p.client.id,
    inGame: room.started,
    app: p.app,
  };
}

function roomPlayers(room) {
  return [...room.players.values()].map((p) => playerInfo(p, room));
}

function broadcastPlayers(room) {
  broadcastRoom(room, { t: 'players', players: roomPlayers(room) });
}

function lanUrls() {
  const skip = /(vEthernet|VirtualBox|VMware|vboxnet|Loopback|Tailscale|Hyper-V|Bluetooth|WSL|Docker)/i;
  const items = [];
  const nets = os.networkInterfaces();

  for (const [name, arr] of Object.entries(nets)) {
    for (const net of arr || []) {
      if (net.family !== 'IPv4' || net.internal) continue;
      items.push({ name, addr: net.address });
    }
  }

  let list = items.filter((i) => !skip.test(i.name));
  if (!list.length) list = items;

  const score = (i) => {
    let s = 0;
    if (/wi-?fi|wlan|wireless/i.test(i.name)) s += 10;
    if (/ethernet/i.test(i.name)) s += 5;
    if (i.addr.startsWith('192.168.')) s += 3;
    else if (i.addr.startsWith('10.')) s += 2;
    else if (/^172\.(1[6-9]|2\d|3[01])\./.test(i.addr)) s += 1;
    return s;
  };
  list.sort((a, b) => score(b) - score(a));

  const urls = [];
  for (const i of list) {
    urls.push({ url: `http://${i.addr}:${PORT}`, voice: false });
    if (secureServer) urls.push({ url: `https://${i.addr}:${HTTPS_PORT}`, voice: true });
  }
  if (!urls.length) {
    urls.push({ url: `http://localhost:${PORT}`, voice: false });
    if (secureServer) urls.push({ url: `https://localhost:${HTTPS_PORT}`, voice: true });
  }
  return urls;
}

function handleMessage(client, msg) {
  switch (msg.t) {
    case 'create': return createRoom(client, msg);
    case 'join': return joinRoom(client, msg);
    case 'start': return startGame(client);
    case 'state': return updateState(client, msg);
    case 'sim': return handleSim(client, msg);
    case 'rtc': return relayRtc(client, msg);
    case 'leave': return cleanup(client);
    default: break;
  }
}

function handleSim(client, msg) {
  const room = rooms.get(client.roomId);
  if (!room) return;
  const p = room.players.get(client.id);
  if (!p) return;
  const res = simApply(room.sim, String(msg.action || ''), msg.payload, p.name);
  if (res.ok) {
    broadcastRoom(room, { t: 'sim', state: room.sim });
  }
  return res;
}

function createRoom(client, msg) {
  if (client.roomId) return;

  // one office per server: replace a stale, empty lobby
  for (const room of rooms.values()) {
    if (room.players.size > 0) {
      send(client, { t: 'error', msg: 'Someone is already hosting on this server.' });
      return;
    }
    rooms.delete(room.code);
  }

  const room = {
    code: newCode(),
    hostId: client.id,
    started: false,
    players: new Map(),
    createdAt: Date.now(),
    sim: simDefault(),
  };
  rooms.set(room.code, room);

  const p = {
    client,
    name: cleanName(msg.name),
    color: 0,
    slot: 0,
    x: 845, y: 985, a: -Math.PI / 2, walk: 0, run: 0,
    app: sanitizeApp(msg.app),
  };
  room.players.set(client.id, p);
  client.roomId = room.code;

  const urls = lanUrls();
  send(client, {
    t: 'room',
    you: client.id,
    code: room.code,
    url: urls[0].url,
    urls,
    players: roomPlayers(room),
    sim: room.sim,
  });
  broadcastPlayers(room);
  console.log(`  room ${room.code} created by ${p.name}`);
}

function joinRoom(client, msg) {
  if (client.roomId) return;

  let room = null;
  for (const r of rooms.values()) if (r.players.size > 0 && !r.started) room = r;
  if (!room) {
    send(client, { t: 'error', msg: 'Nobody is hosting a game here yet.' });
    return;
  }
  if (room.players.size >= MAX_PLAYERS) {
    send(client, { t: 'error', msg: 'That office is full.' });
    return;
  }
  if (!room.sim) room.sim = simDefault();

  const slot = nextSlot(room);
  const p = {
    client,
    name: cleanName(msg.name),
    color: slot % 8,
    slot,
    x: 845, y: 985, a: -Math.PI / 2, walk: 0, run: 0,
    app: sanitizeApp(msg.app),
  };
  room.players.set(client.id, p);
  client.roomId = room.code;

  send(client, {
    t: 'room',
    you: client.id,
    code: room.code,
    url: lanUrls()[0].url,
    urls: lanUrls(),
    players: roomPlayers(room),
    sim: room.sim,
  });
  broadcastPlayers(room);
  console.log(`  room ${room.code} joined by ${p.name}`);
}

function nextSlot(room) {
  const used = new Set([...room.players.values()].map((p) => p.slot));
  let i = 0;
  while (used.has(i)) i++;
  return i;
}

function startGame(client) {
  const room = rooms.get(client.roomId);
  if (!room || room.hostId !== client.id || room.started) return;
  room.started = true;
  broadcastRoom(room, { t: 'start', code: room.code });
  console.log(`  room ${room.code} started (${room.players.size} players)`);
}

function updateState(client, msg) {
  const room = rooms.get(client.roomId);
  if (!room) return;
  const p = room.players.get(client.id);
  if (!p) return;
  if (Number.isFinite(msg.x)) p.x = msg.x;
  if (Number.isFinite(msg.y)) p.y = msg.y;
  if (Number.isFinite(msg.a)) p.a = msg.a;
  p.seated = msg.s === 1 ? 1 : 0;
  p.talking = msg.v === 1 ? 1 : 0;
  p.walk = Number(msg.w) || 0;
  p.run = Number(msg.r) || 0;
}

function relayRtc(client, msg) {
  const room = rooms.get(client.roomId);
  if (!room || !msg.to) return;
  const target = room.players.get(msg.to);
  if (!target) return;
  send(target.client, { t: 'rtc', from: client.id, sdp: msg.sdp, ice: msg.ice });
}

function cleanName(name) {
  const s = String(name || '').trim().slice(0, 16);
  return s || NAMES[(Math.random() * NAMES.length) | 0];
}

const APP_LIMITS = { skin: 6, hair: 7, hairColor: 8, shirt: 12, shirtStyle: 3, pants: 6, build: 3, acc: 6 };

function sanitizeApp(a) {
  const out = { skin: 1, hair: 0, hairColor: 1, shirt: 0, shirtStyle: 0, pants: 0, build: 1, acc: 0 };
  if (!a || typeof a !== 'object') return out;
  for (const [k, max] of Object.entries(APP_LIMITS)) {
    const v = a[k];
    if (Number.isInteger(v) && v >= 0 && v < max) out[k] = v;
  }
  return out;
}

// â”€â”€ sim tick: random events + mission spawning â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.started || room.players.size === 0) continue;
    simTick(room.sim);
  }
}, 2000);

// â”€â”€ snapshot loop â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.started || room.players.size === 0) continue;
    const p = [];
    for (const pl of room.players.values()) {
      p.push({
        i: pl.client.id,
        x: Math.round(pl.x),
        y: Math.round(pl.y),
        a: Math.round(pl.a * 100) / 100,
        v: pl.talking ? 1 : 0,
        s: pl.seated ? 1 : 0,
        w: Math.round(pl.walk * 100) / 100,
        r: Math.round(pl.run * 100) / 100,
      });
    }
    broadcastRoom(room, { t: 's', p });
    if (room.sim) broadcastRoom(room, { t: 'sim', state: room.sim });
  }
}, TICK_MS);

// â”€â”€ heartbeat â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
setInterval(() => {
  for (const client of clients.values()) {
    if (Date.now() - client.lastPong > DEAD_MS) { cleanup(client); continue; }
    try { client.socket.write(makeFrame(0x9, Buffer.alloc(0))); } catch { /* ignore */ }
  }
}, PING_MS);

// â”€â”€ go â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const server = http.createServer(handleRequest);
server.on('upgrade', handleUpgrade);

if (ensureCert()) {
  try {
    const s = https.createServer(
      { pfx: fs.readFileSync(PFX_PATH), passphrase: PFX_PASS },
      handleRequest,
    );
    s.on('upgrade', handleUpgrade);
    s.on('error', (e) => {
      console.warn('  (https unavailable: ' + e.message + ')');
      if (secureServer === s) secureServer = null;
    });
    s.listen(HTTPS_PORT, '0.0.0.0');
    secureServer = s;
  } catch (e) {
    console.warn('  (https unavailable: ' + e.message + ')');
    secureServer = null;
  }
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  ==============================================');
  console.log('   NORTHWIND OFFICE - server');
  console.log('  ==============================================');
  console.log('');
  console.log(`  Local:   http://localhost:${PORT}`);
  if (secureServer) console.log(`  Voice:   https://localhost:${HTTPS_PORT}  (accept the certificate warning)`);
  for (const u of lanUrls()) {
    if (u.url.includes('localhost')) continue;
    console.log(`  ${u.voice ? 'Voice:  ' : 'Network:'} ${u.url}`);
  }
  console.log('');
  console.log('  Open a link above, choose "Host Game", and share the');
  console.log('  address so others can join.');
  console.log('');
  console.log('  Voice chat needs the https link (accept the certificate');
  console.log('  warning once). http links still play, just without voice.');
  console.log('');
  console.log('  Ctrl+C to stop.');
  console.log('');
});

