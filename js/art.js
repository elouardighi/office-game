import { WORLD } from './office.js';
import {
  rr, ell, shadowed, vgrad, hgrad, makeNoise, rng, TAU, lerp, clamp,
} from './util.js';
import {
  SKINS, HAIR_COLORS, SHIRTS, PANTS, BUILDS, defaultAppearance,
} from './appearance.js';

// ─────────────────────────────────────────────────────────────
//  Palette
// ─────────────────────────────────────────────────────────────
const C = {
  wood: '#dcbf94', woodHi: '#edd7b4', woodLo: '#c6a576', woodEdge: '#a2814e',
  woodDark: '#7d5f34',
  fabric: '#4b5462', fabricHi: '#5d6775', fabricLo: '#363d49',
  metal: '#c3cad0', metalHi: '#e6ebef', metalLo: '#8b949c',
  dark: '#282c33', darkHi: '#3a414b',
  screen: '#172030',
  stone: '#efebe2', stoneLo: '#d7d1c4',
  leaf: '#3f7d55', leafHi: '#63a878', leafLo: '#2a5b3d',
  terracotta: '#b06a4a', ceramic: '#e8e4da',
  shirt: '#7fa6cb', shirtHi: '#9cbedd', pants: '#39414f',
  skin: '#e8b592', hair: '#3a2b23',
};

const BOOKS = ['#8c4a3f', '#3f5c7a', '#4f6b4a', '#8a6f3f', '#5c4b6e', '#a86a3a', '#46545e', '#7a3f4a', '#6b7d8c'];

// ─────────────────────────────────────────────────────────────
//  Baking
// ─────────────────────────────────────────────────────────────
let noisePat = null;

export function bakeWorld(layout) {
  const S = 2.4;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(WORLD.w * S);
  cv.height = Math.ceil(WORLD.h * S);
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  noisePat = ctx.createPattern(makeNoise(160, 1337, 0.55), 'repeat');

  drawFloor(ctx);
  for (const it of layout.items) if (it.type === 'rug') drawItem(ctx, it);
  drawWalls(ctx, layout);
  drawLights(ctx, layout.lights);

  const sorted = layout.items
    .filter((i) => i.type !== 'rug')
    .sort((a, b) => a.y + a.h - (b.y + b.h));
  for (const it of sorted) drawItem(ctx, it);

  return cv;
}

// ─────────────────────────────────────────────────────────────
//  Floor
// ─────────────────────────────────────────────────────────────
function drawFloor(ctx) {
  const { w, h } = WORLD;

  ctx.fillStyle = vgrad(ctx, 0, 0, h, [[0, '#c7bfae'], [0.5, '#bfb7a6'], [1, '#b4ac9b']]);
  ctx.fillRect(0, 0, w, h);

  // carpet tiles
  const T = 88;
  for (let y = 0; y < h; y += T) {
    for (let x = 0; x < w; x += T) {
      const alt = ((x / T) | 0) + ((y / T) | 0);
      ctx.fillStyle = alt & 1 ? 'rgba(255,250,240,0.045)' : 'rgba(58,45,28,0.045)';
      ctx.fillRect(x, y, T, T);
    }
  }

  ctx.strokeStyle = 'rgba(80,66,46,0.09)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += T) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 0; y <= h; y += T) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();

  // fabric texture
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = noisePat;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // faint traffic wear down the middle
  const wear = ctx.createLinearGradient(0, 0, 0, h);
  wear.addColorStop(0, 'rgba(0,0,0,0)');
  wear.addColorStop(0.5, 'rgba(60,48,32,0.05)');
  wear.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(600, 420, 380, 300);

  drawMeetingFloor(ctx);
  drawKitchenFloor(ctx);
}

function drawMeetingFloor(ctx) {
  const x0 = 1192, y0 = 26, x1 = 1734, y1 = 476;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();

  ctx.fillStyle = '#c3a377';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  const plank = 36;
  let row = 0;
  for (let y = y0; y < y1; y += plank, row++) {
    ctx.fillStyle = row % 2 ? '#c6a67b' : '#bc9c71';
    ctx.fillRect(x0, y, x1 - x0, plank);

    // grain
    const r = rng(row * 31 + 5);
    ctx.strokeStyle = 'rgba(120,92,55,0.16)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const gy = y + 6 + r() * (plank - 12);
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.bezierCurveTo(x0 + 150, gy + (r() - 0.5) * 6, x0 + 320, gy + (r() - 0.5) * 6, x1, gy + (r() - 0.5) * 4);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(110,82,48,0.28)';
    ctx.fillRect(x0, y, x1 - x0, 1);

    let jx = x0 + ((row * 173) % 240);
    while (jx < x1) {
      ctx.fillStyle = 'rgba(110,82,48,0.2)';
      ctx.fillRect(jx, y, 1.2, plank);
      jx += 240;
    }
  }

  // soft sheen
  const sheen = ctx.createLinearGradient(x0, y0, x1, y1);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(1, 'rgba(80,60,30,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  ctx.restore();
}

function drawKitchenFloor(ctx) {
  const x0 = 1150, y0 = 620, x1 = 1734, y1 = 1094;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();

  ctx.fillStyle = '#d6cfc0';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  const kt = 44;
  for (let y = y0; y < y1; y += kt) {
    for (let x = x0; x < x1; x += kt) {
      const alt = (((x - x0) / kt) | 0) + (((y - y0) / kt) | 0);
      ctx.fillStyle = alt & 1 ? '#d9d2c2' : '#cac3b2';
      ctx.fillRect(x, y, kt, kt);
    }
  }

  ctx.strokeStyle = 'rgba(150,144,132,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x <= x1; x += kt) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  for (let y = y0; y <= y1; y += kt) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  ctx.stroke();

  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = noisePat;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.restore();

  ctx.restore();

  // threshold strips where flooring changes
  ctx.fillStyle = 'rgba(120,108,88,0.35)';
  ctx.fillRect(1150, 620, 3, 474);
  ctx.fillRect(1150, 620, 584, 3);
  ctx.fillRect(1180, 470, 3, 10);
}

function drawLights(ctx, lights) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const l of lights) {
    const r = l.r * 0.85;
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
    g.addColorStop(0, 'rgba(255, 240, 205, 0.055)');
    g.addColorStop(0.6, 'rgba(255, 238, 200, 0.022)');
    g.addColorStop(1, 'rgba(255, 238, 200, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────
//  Walls & glass
// ─────────────────────────────────────────────────────────────
function drawWalls(ctx, layout) {
  const { w, h, wall: T } = WORLD;

  ctx.fillStyle = '#e9e3d7';
  ctx.fillRect(0, 0, w, T);
  ctx.fillRect(0, h - T, w, T);
  ctx.fillRect(0, 0, T, h);
  ctx.fillRect(w - T, 0, T, h);

  // inner edge highlight
  ctx.strokeStyle = 'rgba(255,252,246,0.75)';
  ctx.lineWidth = 2;
  ctx.strokeRect(T - 1, T - 1, w - 2 * T + 2, h - 2 * T + 2);

  // baseboard
  ctx.strokeStyle = 'rgba(150,138,118,0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(T + 2, T + 2, w - 2 * T - 4, h - 2 * T - 4);

  // shadow cast into the room
  const depth = 34;
  const shadowCol = 'rgba(52,42,28,0.20)';
  const g1 = ctx.createLinearGradient(0, T, 0, T + depth);
  g1.addColorStop(0, shadowCol); g1.addColorStop(1, 'rgba(52,42,28,0)');
  ctx.fillStyle = g1; ctx.fillRect(T, T, w - 2 * T, depth);

  const g2 = ctx.createLinearGradient(0, h - T, 0, h - T - depth);
  g2.addColorStop(0, shadowCol); g2.addColorStop(1, 'rgba(52,42,28,0)');
  ctx.fillStyle = g2; ctx.fillRect(T, h - T - depth, w - 2 * T, depth);

  const g3 = ctx.createLinearGradient(T, 0, T + depth, 0);
  g3.addColorStop(0, shadowCol); g3.addColorStop(1, 'rgba(52,42,28,0)');
  ctx.fillStyle = g3; ctx.fillRect(T, T, depth, h - 2 * T);

  const g4 = ctx.createLinearGradient(w - T, 0, w - T - depth, 0);
  g4.addColorStop(0, shadowCol); g4.addColorStop(1, 'rgba(52,42,28,0)');
  ctx.fillStyle = g4; ctx.fillRect(w - T - depth, T, depth, h - 2 * T);

  // gentle wall shading
  const wg = ctx.createLinearGradient(0, 0, 0, T);
  wg.addColorStop(0, 'rgba(120,108,88,0.22)');
  wg.addColorStop(1, 'rgba(120,108,88,0)');
  ctx.fillStyle = wg; ctx.fillRect(0, 0, w, T);

  for (const g of layout.glass) drawGlass(ctx, g);
}

function drawGlass(ctx, g) {
  const vertical = g.h > g.w;

  // shadow cast into the office
  ctx.save();
  const sg = vertical
    ? ctx.createLinearGradient(g.x + g.w, 0, g.x + g.w + 22, 0)
    : ctx.createLinearGradient(0, g.y + g.h, 0, g.y + g.h + 22);
  sg.addColorStop(0, 'rgba(40,50,55,0.20)');
  sg.addColorStop(1, 'rgba(40,50,55,0)');
  ctx.fillStyle = sg;
  if (vertical) ctx.fillRect(g.x + g.w, g.y, 22, g.h);
  else ctx.fillRect(g.x, g.y + g.h, g.w, 22);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(g.x, g.y, g.w, g.h);
  ctx.clip();

  ctx.fillStyle = 'rgba(150,196,216,0.42)';
  ctx.fillRect(g.x, g.y, g.w, g.h);

  // glass tint gradient
  const grad = vertical
    ? ctx.createLinearGradient(g.x, 0, g.x + g.w, 0)
    : ctx.createLinearGradient(0, g.y, 0, g.y + g.h);
  grad.addColorStop(0, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.45, 'rgba(178,208,224,0.20)');
  grad.addColorStop(1, 'rgba(90,140,170,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(g.x, g.y, g.w, g.h);

  // diagonal reflections
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 3;
  const len = vertical ? g.h : g.w;
  for (let i = -len; i < len * 2; i += 74) {
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(g.x - 40, g.y + i);
      ctx.lineTo(g.x + g.w + 40, g.y + i + 46);
    } else {
      ctx.moveTo(g.x + i - 30, g.y - 20);
      ctx.lineTo(g.x + i + 30, g.y + g.h + 20);
    }
    ctx.stroke();
  }
  ctx.restore();

  // frame
  ctx.strokeStyle = 'rgba(78, 96, 106, 0.95)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(g.x + 1, g.y + 1, g.w - 2, g.h - 2);

  // posts
  ctx.fillStyle = 'rgba(92, 108, 118, 0.95)';
  if (vertical) {
    for (let y = g.y; y < g.y + g.h; y += 112) ctx.fillRect(g.x - 1.5, y, g.w + 3, 5);
  } else {
    for (let x = g.x; x < g.x + g.w; x += 112) ctx.fillRect(x, g.y - 1.5, 5, g.h + 3);
  }

  // bright edge
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  if (vertical) ctx.fillRect(g.x, g.y, 1.8, g.h);
  else ctx.fillRect(g.x, g.y, g.w, 1.8);
}

// ─────────────────────────────────────────────────────────────
//  Item dispatch
// ─────────────────────────────────────────────────────────────
const DRAW = {
  desk: drawDesk,
  chair: drawChair,
  confchair: drawConfChair,
  plant: drawPlant,
  shelf: drawShelf,
  whiteboard: drawWhiteboard,
  board: drawBoard,
  printer: drawPrinter,
  cabinet: drawCabinet,
  rug: drawRug,
  sofa: drawSofa,
  armchair: drawArmchair,
  coffeetable: drawCoffeeTable,
  mat: drawMat,
  entrance: drawEntrance,
  meetingtable: drawMeetingTable,
  tv: drawTV,
  counter: drawCounter,
  coffeemachine: drawCoffeeMachine,
  sink: drawSink,
  microwave: drawMicrowave,
  fridge: drawFridge,
  watercooler: drawWaterCooler,
  vending: drawVending,
  roundtable: drawRoundTable,
  stool: drawStool,
  trash: drawTrash,
  bin: drawBin,
  hightable: drawHighTable,
  poster: drawPoster,
};

export function drawItem(ctx, it) {
  const fn = DRAW[it.type];
  if (fn) fn(ctx, it);
}

// ─────────────────────────────────────────────────────────────
//  Desks & chairs
// ─────────────────────────────────────────────────────────────
function drawDesk(ctx, it) {
  const { x, y, w, h, chair } = it;
  const rand = rng((it.seed || 1) * 13 + 7);

  shadowed(ctx, { blur: 16, ox: 1, oy: 8 }, () => {
    rr(ctx, x, y, w, h, 7);
    ctx.fillStyle = '#b99b6c';
    ctx.fill();
  });

  rr(ctx, x, y, w, h, 7);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#f0dab8'], [0.4, '#e4c9a0'], [1, '#c8a878']]);
  ctx.fill();

  ctx.save();
  rr(ctx, x, y, w, h, 7);
  ctx.clip();
  ctx.globalAlpha = 0.09;
  ctx.strokeStyle = '#6d4f2a';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const gy = y + 7 + (i * (h - 14)) / 7;
    ctx.beginPath();
    ctx.moveTo(x + 4, gy);
    ctx.bezierCurveTo(
      x + w * 0.3, gy + (rand() - 0.5) * 5,
      x + w * 0.7, gy + (rand() - 0.5) * 5,
      x + w - 4, gy + (rand() - 0.5) * 4,
    );
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(122,90,50,0.42)';
  ctx.lineWidth = 1.5;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 7);
  ctx.stroke();

  // front lip
  ctx.fillStyle = 'rgba(110,80,45,0.16)';
  rr(ctx, x + 6, y + h - 5.5, w - 12, 3.5, 2);
  ctx.fill();

  drawDeskItems(ctx, it, rand);
}

function drawDeskItems(ctx, it, rand) {
  const { x, y, w, h, chair } = it;
  const back = chair === 'top' ? y + h : y; // edge furthest from the chair
  const dir = chair === 'top' ? -1 : 1;

  drawMonitor(ctx, x + w / 2 - 31, back - (dir < 0 ? 22 : 0), 62, 22);
  drawKeyboard(ctx, x + w / 2 - 25, back - (dir < 0 ? 48 : 22), 50, 17);
  drawMouse(ctx, x + w / 2 + 32, back - (dir < 0 ? 42 : 26));

  // mug
  drawMug(ctx, x + 22, back - (dir < 0 ? 34 : 20), rand());

  // papers
  if (rand() > 0.35) drawPapers(ctx, x + 20, back - (dir < 0 ? 14 : 34), rand());
  // phone on some desks
  if (rand() > 0.55) drawPhone(ctx, x + w - 24, back - (dir < 0 ? 34 : 20));
  // tiny desk plant on a few
  if (rand() > 0.82) {
    ctx.save();
    ctx.translate(x + w - 24, back - (dir < 0 ? 16 : 38));
    ctx.scale(0.4, 0.4);
    ctx.translate(-17, -17);
    drawPlant(ctx, { x: 0, y: 0, w: 34, h: 34 });
    ctx.restore();
  }

  // little bits of personality in the free corners
  if (rand() > 0.6) {
    // water bottle
    const bx = x + 11, by = back - (dir < 0 ? 26 : 28);
    ctx.fillStyle = 'rgba(70,150,195,0.85)';
    rr(ctx, bx - 3, by - 7, 7, 14, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    rr(ctx, bx - 1.4, by - 5, 2.2, 8, 1);
    ctx.fill();
    ctx.fillStyle = '#3f7fa8';
    rr(ctx, bx - 2.4, by - 9, 5.8, 3, 1.2);
    ctx.fill();
  }
  if (rand() > 0.72) {
    // photo frame
    const px = x + w - 12, py = back - (dir < 0 ? 12 : 40);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    rr(ctx, px - 6, py - 4, 12, 10, 1.5); ctx.fill();
    ctx.fillStyle = '#3a4148';
    rr(ctx, px - 6.5, py - 5, 13, 10.5, 1.5); ctx.fill();
    ctx.fillStyle = '#c98a63';
    rr(ctx, px - 4.5, py - 3, 9, 6.5, 0.8); ctx.fill();
    ctx.fillStyle = '#8fb3cf';
    rr(ctx, px - 4.5, py - 3, 9, 3, 0.8); ctx.fill();
  }
  if (rand() > 0.74) {
    // stacked binders
    const bx = x + 9, by = back - (dir < 0 ? 8 : 50);
    const cols = ['#8c4a3f', '#3f5c7a', '#4f6b4a'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      rr(ctx, bx, by + i * 3.4, 24, 3.4, 1);
      ctx.fill();
    }
  }
  if (rand() > 0.8) {
    // headset
    const hx = x + w - 18, hy = back - (dir < 0 ? 46 : 12);
    ctx.strokeStyle = '#2f353d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 8, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
    ctx.fillStyle = '#2f353d';
    rr(ctx, hx - 10, hy - 2, 4, 8, 2); ctx.fill();
    rr(ctx, hx + 6, hy - 2, 4, 8, 2); ctx.fill();
  }
}

function drawMonitor(ctx, x, y, w, h) {
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#000';
  ell(ctx, x + w / 2, y + h + 4, w * 0.3, 4);
  ctx.fill();
  ctx.restore();

  // stand
  ctx.fillStyle = '#2b3037';
  rr(ctx, x + w / 2 - 8, y + h - 7, 16, 11, 2);
  ctx.fill();

  // bezel
  rr(ctx, x, y, w, h, 4);
  ctx.fillStyle = '#23272e';
  ctx.fill();

  // screen
  rr(ctx, x + 2.5, y + 2.5, w - 5, h - 5, 2.5);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#3b5478'], [1, '#151d2a']]);
  ctx.fill();

  // ui blocks
  ctx.fillStyle = 'rgba(150,190,230,0.35)';
  ctx.fillRect(x + 6, y + 5.5, 22, 2.5);
  ctx.fillRect(x + 6, y + 10, 14, 2);
  ctx.fillStyle = 'rgba(230,170,90,0.5)';
  ctx.fillRect(x + 33, y + 6, 9, 9);

  // glare
  ctx.save();
  rr(ctx, x + 2.5, y + 2.5, w - 5, h - 5, 2.5);
  ctx.clip();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#cfe6ff';
  ctx.beginPath();
  ctx.moveTo(x - 6, y + h);
  ctx.lineTo(x + w * 0.55, y - 4);
  ctx.lineTo(x + w * 0.8, y - 4);
  ctx.lineTo(x + w * 0.25, y + h);
  ctx.fill();
  ctx.restore();

  // led
  ctx.fillStyle = '#74e0a0';
  ctx.fillRect(x + w / 2 - 1.5, y + h - 4.5, 3, 1.6);
}

function drawKeyboard(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 2.5);
  ctx.fillStyle = '#dfdcd4';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,105,95,0.45)';
  ctx.lineWidth = 0.8;
  rr(ctx, x, y, w, h, 2.5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,115,105,0.45)';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 10; c++) {
      ctx.fillRect(x + 3 + c * ((w - 6) / 10), y + 3 + r * 4.6, (w - 6) / 10 - 1.4, 2.6);
    }
  }
}

function drawMouse(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ell(ctx, x + 1, y + 4, 6, 3.5);
  ctx.fill();
  ctx.fillStyle = '#e2ded6';
  rr(ctx, x - 4.5, y - 4, 9, 13, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,115,105,0.35)';
  ctx.fillRect(x - 0.7, y - 3, 1.4, 5);
}

function drawMug(ctx, x, y, seed = 0.5) {
  const col = seed > 0.62 ? '#d8e3ea' : seed > 0.32 ? '#e9e4da' : '#c8d6c0';
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ell(ctx, x + 1, y + 4, 7.5, 3);
  ctx.fill();

  ctx.strokeStyle = col;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x + 7, y, 3.4, -1.3, 1.3);
  ctx.stroke();

  ctx.fillStyle = col;
  ell(ctx, x, y, 6.6, 6.6);
  ctx.fill();
  ctx.fillStyle = '#c9a06a';
  ell(ctx, x, y, 4.6, 4.6);
  ctx.fill();
  ctx.fillStyle = '#6b4423';
  ell(ctx, x, y, 3.6, 3.6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, 5.8, -2.5, -1.2);
  ctx.stroke();
}

function drawPapers(ctx, x, y, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.18);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  rr(ctx, -8, -5, 20, 14, 1.5); ctx.fill();
  ctx.fillStyle = '#f8f6f1';
  rr(ctx, -9, -6, 20, 14, 1.5); ctx.fill();
  ctx.fillStyle = 'rgba(120,140,160,0.5)';
  for (let i = 0; i < 4; i++) ctx.fillRect(-6.5, -3 + i * 3, 12 - (i % 2) * 4, 1.2);
  ctx.restore();
}

function drawPhone(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ell(ctx, x, y + 3, 9, 5);
  ctx.fill();
  ctx.fillStyle = '#2f343b';
  rr(ctx, x - 9, y - 6, 18, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#454c55';
  rr(ctx, x - 6, y - 8.5, 12, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = '#8fe0a8';
  ctx.fillRect(x + 4, y + 2.5, 3, 2);
}

function drawChair(ctx, it) {
  const { x, y, w, h, face } = it;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rad = Math.min(w, h) * 0.46;

  // contact shadow
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.fillStyle = '#141110';
  ell(ctx, cx + 1.5, cy + 4, rad * 0.95, rad * 0.6);
  ctx.fill();
  ctx.restore();

  // five-star base
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#2b3037';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.35;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.88);
    ctx.stroke();
  }
  ctx.fillStyle = '#20252b';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.35;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad * 0.88, 2.6, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#454c55';
  ctx.beginPath();
  ctx.arc(0, 0, rad * 0.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5b636d';
  ctx.beginPath();
  ctx.arc(-0.8, -0.8, rad * 0.18, 0, TAU);
  ctx.fill();
  ctx.restore();

  // backrest (behind the seat)
  const up = face === 'up';
  const by = up ? y + h - 13 : y + 1;
  ctx.fillStyle = '#2c323a';
  rr(ctx, x + 2.5, by, w - 5, 13, 6);
  ctx.fill();
  ctx.fillStyle = '#3a424c';
  rr(ctx, x + 5, by + (up ? 2 : 3.5), w - 10, 6, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  rr(ctx, x + 7, by + (up ? 4 : 5.5), w - 14, 2.2, 1.2);
  ctx.fill();

  // seat
  rr(ctx, x + 6, y + 11, w - 12, h - 22, 7);
  const seatTop = it.accent ? '#c98a63' : C.fabricHi;
  const seatBot = it.accent ? '#ad6a45' : C.fabric;
  ctx.fillStyle = vgrad(ctx, 0, y + 11, y + h - 11, [[0, seatTop], [1, seatBot]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,16,14,0.45)';
  ctx.lineWidth = 1.2;
  rr(ctx, x + 6, y + 11, w - 12, h - 22, 7);
  ctx.stroke();

  // cushion seam
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  rr(ctx, x + 9, y + 14, w - 18, h - 28, 5);
  ctx.stroke();
}

function drawConfChair(ctx, it) {
  const { x, y, w, h, face } = it;
  const cx = x + w / 2;
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#000';
  ell(ctx, cx, y + h - 3, w * 0.4, 6);
  ctx.fill();
  ctx.restore();

  const up = face === 'up';
  // back
  ctx.fillStyle = '#3a3f47';
  rr(ctx, x + 4, up ? y + h - 12 : y, w - 8, 12, 5);
  ctx.fill();
  // seat
  rr(ctx, x + 7, y + 10, w - 14, h - 20, 6);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#5a6472'], [1, '#454e5b']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  rr(ctx, x + 7, y + 10, w - 14, h - 20, 6);
  ctx.stroke();
  // legs
  ctx.strokeStyle = '#2e333a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 14); ctx.lineTo(x + 4, y + 2);
  ctx.moveTo(x + w - 10, y + 14); ctx.lineTo(x + w - 4, y + 2);
  ctx.moveTo(x + 10, y + h - 14); ctx.lineTo(x + 4, y + h - 2);
  ctx.moveTo(x + w - 10, y + h - 14); ctx.lineTo(x + w - 4, y + h - 2);
  ctx.stroke();
}

// ─────────────────────────────────────────────────────────────
//  Plants & decor
// ─────────────────────────────────────────────────────────────
function drawPlant(ctx, it) {
  const { x, y, w, h } = it;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) * 0.5;

  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = '#20180f';
  ell(ctx, cx + 2, cy + r * 0.5, r * 0.85, r * 0.5);
  ctx.fill();
  ctx.restore();

  // pot
  ctx.fillStyle = '#b4714f';
  ell(ctx, cx, cy + r * 0.16, r * 0.52, r * 0.46);
  ctx.fill();
  ctx.fillStyle = '#8f553b';
  ell(ctx, cx, cy + r * 0.24, r * 0.46, r * 0.34);
  ctx.fill();
  ctx.fillStyle = '#4a3423';
  ell(ctx, cx, cy + r * 0.1, r * 0.42, r * 0.34);
  ctx.fill();

  // leaves
  const rand = rng(Math.round(x * 3 + y));
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand() * 0.5;
    const len = r * (0.55 + rand() * 0.5);
    ctx.save();
    ctx.translate(cx, cy - r * 0.05);
    ctx.rotate(a);
    const g = ['#478a5e', '#3a7550', '#2e6243', '#54a06d'][i % 4];
    ctx.fillStyle = g;
    ell(ctx, len * 0.62, 0, len * 0.56, len * 0.24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(len * 0.15, 0);
    ctx.lineTo(len * 1.05, 0);
    ctx.stroke();
    ctx.restore();
  }

  // highlight
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ell(ctx, cx - r * 0.2, cy - r * 0.28, r * 0.3, r * 0.16);
  ctx.fill();
}

function drawShelf(ctx, it) {
  const { x, y, w, h } = it;
  const rand = rng((it.seed || 2) * 17);

  shadowed(ctx, { blur: 12, oy: 6 }, () => {
    rr(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#a8845a';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 4);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#b8946a'], [1, '#9c7a52']]);
  ctx.fill();

  ctx.save();
  rr(ctx, x + 3, y + 3, w - 6, h - 6, 2);
  ctx.clip();
  // backing
  ctx.fillStyle = '#6f5539';
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

  let bx = x + 8;
  while (bx < x + w - 10) {
    const bw = 5 + rand() * 6;
    const bh = 22 + rand() * 14;
    ctx.fillStyle = BOOKS[(rand() * BOOKS.length) | 0];
    rr(ctx, bx, y + h - 6 - bh, bw, bh, 1);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(bx + 1, y + h - 5 - bh, 1.2, bh - 2);
    bx += bw + 1.5;
    if (rand() > 0.9) bx += 10;
  }
  // shelf board
  ctx.fillStyle = 'rgba(90,66,40,0.55)';
  ctx.fillRect(x + 3, y + h - 6, w - 6, 3);
  ctx.restore();

  ctx.strokeStyle = 'rgba(90,66,40,0.5)';
  ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 4);
  ctx.stroke();
}

function drawWhiteboard(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 10, ox: 4, oy: 3 }, () => {
    rr(ctx, x, y, w, h, 3);
    ctx.fillStyle = '#f4f3ef';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 3);
  ctx.fillStyle = vgrad(ctx, x, 0, x + w, [[0, '#ffffff'], [1, '#e8e7e2']]);
  ctx.fill();

  ctx.save();
  rr(ctx, x, y, w, h, 3);
  ctx.clip();
  // sticky notes along the board
  const notes = ['#f2d16b', '#e8907f', '#8fc9a8', '#7fb2d6'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = notes[i % notes.length];
    ctx.fillRect(x + 2, y + 18 + i * 44, w - 4, 16);
  }
  // scribble lines
  ctx.strokeStyle = 'rgba(70,80,95,0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 8 + i * 32);
    ctx.lineTo(x + 10, y + 8 + i * 32);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(150,150,145,0.6)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 3);
  ctx.stroke();
}

function drawBoard(ctx, it) {
  const { x, y, w, h } = it;
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(x + 2, y + h, w, 4);
  ctx.fillStyle = '#f7f6f2';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(150,150,145,0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);

  const rand = rng(9);
  ctx.strokeStyle = 'rgba(80,110,150,0.6)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 14 + rand() * 60, y + 3.5);
    ctx.lineTo(x + 40 + rand() * 80, y + 3.5);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8907f';
  ctx.fillRect(x + w - 30, y + 2, 12, 10);
  ctx.fillStyle = '#f2d16b';
  ctx.fillRect(x + w - 46, y + 2, 12, 10);
}

function drawPrinter(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 14, oy: 7 }, () => {
    rr(ctx, x, y, w, h, 6);
    ctx.fillStyle = '#d9d7d1';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 6);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#eeede9'], [1, '#c8c6c0']]);
  ctx.fill();

  // lid seam
  ctx.strokeStyle = 'rgba(120,118,112,0.45)';
  ctx.lineWidth = 1.2;
  rr(ctx, x + 8, y + 8, w - 16, h - 26, 4);
  ctx.stroke();

  // output tray
  ctx.fillStyle = '#b9b7b1';
  rr(ctx, x + 16, y + h - 22, w - 32, 12, 2);
  ctx.fill();
  ctx.fillStyle = '#f8f6f1';
  rr(ctx, x + 20, y + h - 26, w - 40, 8, 1);
  ctx.fill();
  ctx.fillStyle = 'rgba(130,140,150,0.4)';
  for (let i = 0; i < 3; i++) ctx.fillRect(x + 24, y + h - 24 + i * 2, w - 48, 0.8);

  // control panel
  ctx.fillStyle = '#2f3439';
  rr(ctx, x + w - 30, y + 8, 22, 12, 2);
  ctx.fill();
  ctx.fillStyle = '#7fe0a1';
  ctx.fillRect(x + w - 26, y + 11, 4, 3);
  ctx.fillStyle = '#e0a24c';
  ctx.fillRect(x + w - 19, y + 11, 4, 3);

  ctx.strokeStyle = 'rgba(110,108,102,0.55)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 6);
  ctx.stroke();
}

function drawCabinet(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 12, oy: 6 }, () => {
    rr(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#b9bcc0';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 4);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#d5d8db'], [1, '#b0b4b9']]);
  ctx.fill();

  ctx.strokeStyle = 'rgba(100,104,110,0.5)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + (h / 3) * i);
    ctx.lineTo(x + w - 3, y + (h / 3) * i);
    ctx.stroke();
  }
  // handles
  ctx.fillStyle = '#7d838a';
  for (let i = 0; i < 3; i++) {
    rr(ctx, x + w / 2 - 9, y + (h / 3) * i + h / 6 - 2, 18, 3.5, 1.8);
    ctx.fill();
  }
  // label
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  rr(ctx, x + 6, y + 7, 20, 9, 1.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(100,104,110,0.45)';
  rr(ctx, x, y, w, h, 4);
  ctx.stroke();
}

function drawRug(ctx, it) {
  const { x, y, w, h } = it;
  ctx.save();
  ctx.globalAlpha = 0.95;
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = '#3c5f63';
  ctx.fill();

  // cream border band
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#d9c9a8';
  ctx.lineWidth = 9;
  rr(ctx, x + 12, y + 12, w - 24, h - 24, 9);
  ctx.stroke();

  // inner field
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = '#4d757a';
  rr(ctx, x + 26, y + 26, w - 52, h - 52, 6);
  ctx.fill();

  // stripe pattern
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#223c40';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(x + 40, y + 44 + i * 30, w - 80, 8);
  }
  ctx.restore();
}

function drawSofa(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 16, oy: 8 }, () => {
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = '#6c7583';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#7b8492'], [1, '#5d6674']]);
  ctx.fill();

  // backrest along the bottom (against the wall)
  ctx.fillStyle = '#4d5664';
  rr(ctx, x + 6, y + h - 20, w - 12, 17, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  rr(ctx, x + 10, y + h - 18, w - 20, 4, 2);
  ctx.fill();

  // seat cushions
  const n = 2;
  const cw = (w - 28) / n;
  for (let i = 0; i < n; i++) {
    rr(ctx, x + 10 + i * (cw + 8), y + 10, cw, h - 34, 8);
    ctx.fillStyle = vgrad(ctx, 0, y + 10, y + h - 24, [[0, '#8b94a2'], [1, '#6b7482']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    rr(ctx, x + 10 + i * (cw + 8), y + 10, cw, h - 34, 8);
    ctx.stroke();
  }

  // pillows
  ctx.save();
  ctx.translate(x + 36, y + h - 22);
  ctx.rotate(-0.2);
  ctx.fillStyle = '#d9a45c';
  rr(ctx, -13, -13, 26, 26, 7);
  ctx.fill();
  ctx.restore();

  // armrests
  ctx.fillStyle = '#586170';
  rr(ctx, x, y + 6, 10, h - 12, 5); ctx.fill();
  rr(ctx, x + w - 10, y + 6, 10, h - 12, 5); ctx.fill();
}

function drawArmchair(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 14, oy: 7 }, () => {
    rr(ctx, x, y, w, h, 14);
    ctx.fillStyle = '#6c7583';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#7d8694'], [1, '#5f6876']]);
  ctx.fill();
  // backrest on the right (facing left)
  ctx.fillStyle = '#4d5664';
  rr(ctx, x + w - 18, y + 6, 15, h - 12, 7);
  ctx.fill();
  // seat
  rr(ctx, x + 8, y + 10, w - 30, h - 20, 9);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#8b94a2'], [1, '#6d7684']]);
  ctx.fill();
  // armrests
  ctx.fillStyle = '#586170';
  rr(ctx, x + 6, y, w - 14, 7, 3.5); ctx.fill();
  rr(ctx, x + 6, y + h - 7, w - 14, 7, 3.5); ctx.fill();
}

function drawCoffeeTable(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 12, oy: 6 }, () => {
    rr(ctx, x, y, w, h, 8);
    ctx.fillStyle = '#b58a58';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#d6ac78'], [1, '#b98d5b']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,80,45,0.4)';
  ctx.lineWidth = 1.4;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 8);
  ctx.stroke();

  // magazine
  ctx.save();
  ctx.translate(x + 32, y + 28);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#f4f2ec';
  rr(ctx, -14, -18, 28, 36, 2);
  ctx.fill();
  ctx.fillStyle = '#3f6d8f';
  ctx.fillRect(-11, -15, 22, 12);
  ctx.fillStyle = 'rgba(120,140,160,0.5)';
  for (let i = 0; i < 5; i++) ctx.fillRect(-11, 0 + i * 3.5, 20 - (i % 2) * 5, 1.4);
  ctx.restore();

  // mug on the table
  drawMug(ctx, x + w - 26, y + h - 18, 0.2);
}

function drawMat(ctx, it) {
  const { x, y, w, h } = it;
  ctx.save();
  ctx.globalAlpha = 0.9;
  rr(ctx, x, y, w, h, 3);
  ctx.fillStyle = '#4a4a4a';
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#6a6a6a';
  ctx.lineWidth = 2;
  rr(ctx, x + 5, y + 5, w - 10, h - 10, 2);
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = '#8a8a8a';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 10 + i * ((w - 20) / 5), y + 8);
    ctx.lineTo(x + 10 + i * ((w - 20) / 5), y + h - 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEntrance(ctx, it) {
  const { x, y, w } = it;
  // glass double doors inside the wall band
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, WORLD.wall);
  ctx.clip();

  ctx.fillStyle = 'rgba(150,190,205,0.35)';
  ctx.fillRect(x, y, w, WORLD.wall);

  ctx.strokeStyle = 'rgba(90,110,120,0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 1, y + 2, w - 2, WORLD.wall - 4);

  // center seam
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 2);
  ctx.lineTo(x + w / 2, y + WORLD.wall - 2);
  ctx.stroke();

  // handles
  ctx.fillStyle = '#b9c1c8';
  rr(ctx, x + w / 2 - 12, y + WORLD.wall / 2 - 3, 4, 10, 2); ctx.fill();
  rr(ctx, x + w / 2 + 8, y + WORLD.wall / 2 - 3, 4, 10, 2); ctx.fill();

  // reflection
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 18, y + WORLD.wall);
  ctx.lineTo(x + 42, y);
  ctx.moveTo(x + 62, y + WORLD.wall);
  ctx.lineTo(x + 86, y);
  ctx.stroke();
  ctx.restore();

  // exit sign
  ctx.fillStyle = 'rgba(40, 180, 110, 0.9)';
  rr(ctx, x + w / 2 - 20, y - 9, 40, 9, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(230,255,240,0.9)';
  ctx.fillRect(x + w / 2 - 13, y - 6.5, 26, 3.5);
}

// ─────────────────────────────────────────────────────────────
//  Meeting room
// ─────────────────────────────────────────────────────────────
function drawMeetingTable(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 22, oy: 10 }, () => {
    rr(ctx, x, y, w, h, 22);
    ctx.fillStyle = '#b08a58';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 22);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#e6c79a'], [0.5, '#d9b685'], [1, '#c09c6a']]);
  ctx.fill();

  ctx.save();
  rr(ctx, x, y, w, h, 22);
  ctx.clip();
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = '#6d4f2a';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const gy = y + 12 + (i * (h - 24)) / 9;
    ctx.beginPath();
    ctx.moveTo(x + 10, gy);
    ctx.bezierCurveTo(x + w * 0.4, gy + 4, x + w * 0.6, gy - 4, x + w - 10, gy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(120,88,50,0.4)';
  ctx.lineWidth = 2;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 22);
  ctx.stroke();

  // items on the table
  // laptop
  ctx.save();
  ctx.translate(x + 74, y + 52);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  rr(ctx, -26, -14, 52, 34, 4); ctx.fill();
  ctx.fillStyle = '#3a4149';
  rr(ctx, -24, -18, 48, 30, 4); ctx.fill();
  ctx.fillStyle = '#1b2432';
  rr(ctx, -20, -14, 40, 22, 2); ctx.fill();
  ctx.fillStyle = '#d7d9dc';
  rr(ctx, -24, 10, 48, 6, 2); ctx.fill();
  ctx.restore();

  // papers
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(x + 180 + i * 34, y + 44);
    ctx.rotate((i - 1) * 0.12);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    rr(ctx, -14, -17, 28, 36, 2); ctx.fill();
    ctx.fillStyle = '#fbfaf6';
    rr(ctx, -15, -18, 28, 36, 2); ctx.fill();
    ctx.fillStyle = 'rgba(130,145,160,0.5)';
    for (let k = 0; k < 6; k++) ctx.fillRect(-11, -13 + k * 4.6, 20 - (k % 3) * 4, 1.5);
    ctx.restore();
  }

  // water bottles
  for (const bx of [x + w - 70, x + w - 40]) {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ell(ctx, bx + 1, y + h - 34, 7, 4); ctx.fill();
    ctx.fillStyle = 'rgba(120,190,225,0.85)';
    ell(ctx, bx, y + h - 38, 6.5, 7.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ell(ctx, bx - 2, y + h - 40, 2.2, 3.2); ctx.fill();
    ctx.fillStyle = '#3f7fa8';
    rr(ctx, bx - 3, y + h - 47, 6, 5, 1.5); ctx.fill();
  }

  // notebook
  ctx.save();
  ctx.translate(x + 250, y + h - 44);
  ctx.rotate(0.1);
  ctx.fillStyle = '#2f4e6b';
  rr(ctx, -16, -11, 32, 24, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  rr(ctx, -13, -8, 26, 18, 1); ctx.fill();
  ctx.restore();
}

function drawTV(ctx, it) {
  const { x, y, w, h } = it;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x - 8, y + 3, w + 8, h);
  ctx.fillStyle = '#1c2026';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = vgrad(ctx, x, 0, x + w, [[0, '#2f4a6d'], [1, '#131c28']]);
  ctx.fillRect(x + 2, y + 4, w - 4, h - 8);
  ctx.fillStyle = 'rgba(160,200,240,0.22)';
  ctx.fillRect(x + 3, y + 8, w - 6, 30);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────
//  Kitchen
// ─────────────────────────────────────────────────────────────
function drawCounter(ctx, it) {
  const { x, y, w, h } = it;
  const vertical = h > w;

  shadowed(ctx, { blur: 16, oy: 8 }, () => {
    ctx.fillStyle = '#5b646d';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
  });

  // dark cabinet body showing at the edges
  ctx.fillStyle = vgrad(ctx, x, 0, x + w, [[0, '#5b646d'], [1, '#454e57']]);
  rr(ctx, x, y, w, h, 4);
  ctx.fill();

  // wood front panel along the side facing the room
  const fi = 10;
  if (vertical) {
    const fg = ctx.createLinearGradient(x, 0, x + fi, 0);
    fg.addColorStop(0, '#c49a68');
    fg.addColorStop(1, '#9d7748');
    ctx.fillStyle = fg;
    ctx.fillRect(x, y + 3, fi, h - 6);
  } else {
    const fg = ctx.createLinearGradient(0, y, 0, y + fi);
    fg.addColorStop(0, '#c49a68');
    fg.addColorStop(1, '#9d7748');
    ctx.fillStyle = fg;
    ctx.fillRect(x + 3, y, w - 6, fi);
  }

  // quartz worktop
  const tx = vertical ? x + fi : x + 4;
  const ty = vertical ? y + 4 : y + fi;
  const tw = vertical ? w - fi - 4 : w - 8;
  const th = vertical ? h - 8 : h - fi - 4;
  rr(ctx, tx, ty, tw, th, 2.5);
  ctx.fillStyle = vgrad(ctx, 0, ty, ty + th, [[0, '#f7f4ec'], [1, '#ded8cb']]);
  ctx.fill();

  ctx.save();
  rr(ctx, tx, ty, tw, th, 2.5);
  ctx.clip();
  const rand = rng(Math.round(x + y));
  ctx.strokeStyle = 'rgba(160,155,145,0.13)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const sx = tx + rand() * tw;
    const sy = ty + rand() * th;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx + 20, sy + 12, sx + 10, sy + 34, sx + 44, sy + 46);
    ctx.stroke();
  }
  ctx.restore();

  // backsplash along the wall side
  ctx.fillStyle = 'rgba(176, 200, 212, 0.55)';
  if (vertical) ctx.fillRect(x + w - 7, y, 7, h);
  else ctx.fillRect(x, y + h - 7, w, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  if (vertical) ctx.fillRect(x + w - 7, y, 1.5, h);
  else ctx.fillRect(x, y + h - 7, w, 1.5);

  // bright front edge facing the room
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  if (vertical) ctx.fillRect(tx, ty, tw, 1.6);
  else ctx.fillRect(tx, ty, 1.6, th);

  // worktop edge shadow
  ctx.strokeStyle = 'rgba(120,118,110,0.5)';
  ctx.lineWidth = 1.2;
  rr(ctx, tx, ty, tw, th, 2.5);
  ctx.stroke();

  if (vertical) {
    // small props along the right-hand counter
    ctx.fillStyle = 'rgba(90,100,110,0.55)';
    rr(ctx, x + 12, y + 300, 40, 16, 3); ctx.fill();       // tray
    ctx.fillStyle = '#d9d4c8';
    rr(ctx, x + 16, y + 302, 30, 11, 2); ctx.fill();
    ctx.fillStyle = '#7f8b95';
    ell(ctx, x + 34, y + 344, 12, 9); ctx.fill();          // bowl
    ctx.fillStyle = '#e8b25e';
    ell(ctx, x + 34, y + 343, 9, 6.5); ctx.fill();
  } else {
    // kettle + cutting board + bowl
    ctx.fillStyle = '#4a525b';
    rr(ctx, x + 96, y + 24, 36, 34, 8); ctx.fill();
    ctx.fillStyle = '#c6cdd3';
    rr(ctx, x + 100, y + 27, 28, 26, 6); ctx.fill();
    ctx.fillStyle = '#8b949c';
    ctx.fillRect(x + 130, y + 34, 10, 5);
    ctx.fillStyle = '#b58a58';
    rr(ctx, x + 190, y + 20, 66, 42, 5); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    rr(ctx, x + 196, y + 26, 54, 30, 4); ctx.fill();
    ctx.fillStyle = '#e9e4da';
    ell(ctx, x + 320, y + 40, 20, 13); ctx.fill();
  }
}

function drawCoffeeMachine(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 10, oy: 5 }, () => {
    rr(ctx, x, y, w, h, 5);
    ctx.fillStyle = '#2f353c';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 5);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#565f68'], [0.45, '#3a4149'], [1, '#242a31']]);
  ctx.fill();

  // chrome top band
  ctx.fillStyle = vgrad(ctx, 0, y, y + 12, [[0, '#eef2f5'], [0.5, '#b9c1c8'], [1, '#7d858d']]);
  rr(ctx, x + 3, y + 3, w - 6, 9, 3);
  ctx.fill();

  // bean hopper
  ctx.fillStyle = 'rgba(90,60,40,0.9)';
  rr(ctx, x + w / 2 - 8, y + 5, 16, 6, 2);
  ctx.fill();

  // group head
  ctx.fillStyle = '#c6ced5';
  rr(ctx, x + w / 2 - 10, y + h - 27, 20, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#3a4148';
  rr(ctx, x + w / 2 - 5, y + h - 16, 10, 6, 2);
  ctx.fill();
  // drip spout
  ctx.fillStyle = '#1d2227';
  ctx.fillRect(x + w / 2 - 1.5, y + h - 12, 3, 4);

  // cup
  ctx.fillStyle = '#f6f4f0';
  ell(ctx, x + w / 2, y + h - 4.5, 5.4, 4.2);
  ctx.fill();
  ctx.fillStyle = '#5a3520';
  ell(ctx, x + w / 2, y + h - 4.5, 3.8, 3);
  ctx.fill();

  // steam wand
  ctx.strokeStyle = '#b9c1c8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x + w - 9, y + h - 24);
  ctx.lineTo(x + w - 12, y + h - 10);
  ctx.stroke();

  // indicators
  ctx.fillStyle = '#f0b45c';
  ell(ctx, x + 9, y + h - 30, 2.4, 2.4); ctx.fill();
  ctx.fillStyle = '#7fe0a1';
  ell(ctx, x + w - 9, y + h - 34, 2.2, 2.2); ctx.fill();

  // brand strip
  ctx.fillStyle = 'rgba(230,236,240,0.5)';
  rr(ctx, x + 8, y + 16, w - 16, 3, 1.5);
  ctx.fill();

  ctx.strokeStyle = 'rgba(15,18,22,0.6)';
  ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 5);
  ctx.stroke();
}

function drawSink(ctx, it) {
  const { x, y, w, h } = it;
  // basin
  ctx.fillStyle = '#6f7880';
  rr(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#39424a'], [1, '#59636c']]);
  rr(ctx, x + 4, y + 4, w - 8, h - 8, 4);
  ctx.fill();
  // drain
  ctx.fillStyle = '#8d959c';
  ell(ctx, x + w / 2, y + h / 2 + 2, 4, 4);
  ctx.fill();
  ctx.fillStyle = '#2b3238';
  ell(ctx, x + w / 2, y + h / 2 + 2, 2, 2);
  ctx.fill();
  // faucet
  ctx.strokeStyle = '#d3dade';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + w - 8, y + 4);
  ctx.lineTo(x + w - 8, y + 12);
  ctx.quadraticCurveTo(x + w - 8, y + 20, x + w - 18, y + 20);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawMicrowave(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 8, oy: 4 }, () => {
    rr(ctx, x, y, w, h, 3);
    ctx.fillStyle = '#2f353c';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 3);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#525a63'], [1, '#2b3138']]);
  ctx.fill();
  // door window
  ctx.fillStyle = '#161c22';
  rr(ctx, x + 4, y + 5, w - 14, h - 10, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,150,175,0.22)';
  rr(ctx, x + 6, y + 7, w - 18, h - 14, 1.5);
  ctx.fill();
  // panel
  ctx.fillStyle = '#c6ced5';
  rr(ctx, x + w - 9, y + 5, 5, h - 10, 1.5);
  ctx.fill();
  ctx.fillStyle = '#8fe0a8';
  ctx.fillRect(x + w - 8, y + 8, 3, 2);
  ctx.strokeStyle = 'rgba(15,18,22,0.6)';
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 3);
  ctx.stroke();
}

function drawFridge(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 18, oy: 9 }, () => {
    rr(ctx, x, y, w, h, 8);
    ctx.fillStyle = '#ccd2d7';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = vgrad(ctx, x, 0, x + w, [[0, '#eef1f3'], [0.4, '#d6dbe0'], [1, '#aeb6bd']]);
  ctx.fill();

  // doors
  ctx.strokeStyle = 'rgba(110,120,128,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 5, y + h * 0.36);
  ctx.lineTo(x + w - 5, y + h * 0.36);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 4);
  ctx.lineTo(x + 5, y + h - 4);
  ctx.moveTo(x + w - 5, y + 4);
  ctx.lineTo(x + w - 5, y + h - 4);
  ctx.stroke();

  // handles
  ctx.fillStyle = '#8b939b';
  rr(ctx, x + w - 14, y + 16, 4, 26, 2);
  ctx.fill();
  rr(ctx, x + w - 14, y + h * 0.44, 4, 22, 2);
  ctx.fill();

  // magnets & notes
  ctx.fillStyle = '#f2d16b';
  ctx.fillRect(x + 14, y + 24, 12, 12);
  ctx.fillStyle = '#e8907f';
  ctx.fillRect(x + 30, y + 30, 10, 10);
  ctx.fillStyle = '#8fc9a8';
  ctx.fillRect(x + 16, y + 46, 9, 9);

  ctx.strokeStyle = 'rgba(100,108,116,0.45)';
  ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 8);
  ctx.stroke();
}

function drawWaterCooler(ctx, it) {
  const { x, y, w, h } = it;
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#1c1710';
  ell(ctx, cx + 2, cy + h * 0.38, w * 0.42, h * 0.2);
  ctx.fill();
  ctx.restore();

  // base unit
  ctx.fillStyle = vgrad(ctx, 0, cy, cy + h * 0.4, [[0, '#dfe3e6'], [1, '#a8b0b7']]);
  rr(ctx, x + 6, cy - 2, w - 12, h * 0.42, 5);
  ctx.fill();

  // taps
  ctx.fillStyle = '#5f6b76';
  rr(ctx, cx - 9, cy + 6, 6, 8, 2); ctx.fill();
  ctx.fillStyle = '#c0574f';
  rr(ctx, cx - 8, cy + 12, 4, 5, 1.5); ctx.fill();
  ctx.fillStyle = '#4f8fc0';
  rr(ctx, cx + 3, cy + 6, 6, 8, 2); ctx.fill();
  ctx.fillStyle = '#3f6f9a';
  rr(ctx, cx + 4, cy + 12, 4, 5, 1.5); ctx.fill();

  // big bottle
  const bg = ctx.createRadialGradient(cx - 6, cy - 16, 2, cx, cy - 10, w * 0.55);
  bg.addColorStop(0, 'rgba(190,235,255,0.95)');
  bg.addColorStop(0.6, 'rgba(95,180,225,0.9)');
  bg.addColorStop(1, 'rgba(45,130,180,0.92)');
  ctx.fillStyle = bg;
  ell(ctx, cx, cy - 10, w * 0.42, h * 0.34);
  ctx.fill();

  // water line
  ctx.fillStyle = 'rgba(230,250,255,0.5)';
  ell(ctx, cx, cy - 8, w * 0.3, h * 0.2);
  ctx.fill();

  // neck + cap
  ctx.fillStyle = 'rgba(70,150,195,0.95)';
  ell(ctx, cx, cy - 10, w * 0.13, h * 0.1);
  ctx.fill();
  ctx.fillStyle = '#4a8cb8';
  ell(ctx, cx, cy - 12, w * 0.09, h * 0.07);
  ctx.fill();

  // shine
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ell(ctx, cx - w * 0.16, cy - h * 0.2, w * 0.08, h * 0.11);
  ctx.fill();
}

function drawVending(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 18, oy: 9 }, () => {
    rr(ctx, x, y, w, h, 6);
    ctx.fillStyle = '#2e3740';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 6);
  ctx.fillStyle = vgrad(ctx, x, 0, x + w, [[0, '#3d4854'], [1, '#232b33']]);
  ctx.fill();

  // glass window
  ctx.fillStyle = '#141b22';
  rr(ctx, x + 6, y + 8, w - 18, h * 0.55, 3);
  ctx.fill();

  // snack rows
  const cols = 3, rows = 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = x + 10 + c * ((w - 26) / cols);
      const sy = y + 13 + r * ((h * 0.55 - 12) / rows);
      ctx.fillStyle = ['#d9776b', '#e0b45c', '#7fb2d6', '#8fc9a8', '#c78fb0'][(r * cols + c) % 5];
      rr(ctx, sx, sy, ((w - 26) / cols) - 4, ((h * 0.55 - 12) / rows) - 4, 1.5);
      ctx.fill();
    }
  }

  // glow
  ctx.fillStyle = 'rgba(120,190,230,0.10)';
  rr(ctx, x + 6, y + 8, w - 18, h * 0.55, 3);
  ctx.fill();

  // keypad
  ctx.fillStyle = '#0f151b';
  rr(ctx, x + 6, y + h * 0.68, w - 18, 16, 2);
  ctx.fill();
  ctx.fillStyle = '#7fe0a1';
  ctx.fillRect(x + 10, y + h * 0.68 + 4, 8, 2.5);
  ctx.fillStyle = '#e0a24c';
  for (let i = 0; i < 3; i++) ctx.fillRect(x + 22 + i * 6, y + h * 0.68 + 4, 3.5, 2.5);

  // dispenser slot
  ctx.fillStyle = '#0b0f13';
  rr(ctx, x + 8, y + h - 22, w - 22, 12, 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(150,170,185,0.35)';
  ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 6);
  ctx.stroke();
}

function drawRoundTable(ctx, it) {
  const { x, y, w, h } = it;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) / 2;

  shadowed(ctx, { blur: 16, oy: 8 }, () => {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = '#c8a878';
    ctx.fill();
  });
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 4, cx, cy, r);
  g.addColorStop(0, '#efd9b5');
  g.addColorStop(1, '#c4a06d');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();

  ctx.strokeStyle = 'rgba(120,88,50,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1, 0, TAU); ctx.stroke();

  // fruit bowl
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(120,90,55,0.25)';
  ell(ctx, 2, 4, 20, 12); ctx.fill();
  ctx.fillStyle = '#e9e4da';
  ell(ctx, 0, 0, 19, 11); ctx.fill();
  ctx.fillStyle = '#8f9a7a';
  ell(ctx, 0, -1, 15, 8); ctx.fill();
  const fruits = [['#d9663f', -6, -3], ['#e0b13c', 4, -4], ['#7fa858', 8, 2], ['#c9563f', -2, 3]];
  for (const [col, fx, fy] of fruits) {
    ctx.fillStyle = col;
    ell(ctx, fx, fy, 5, 4.4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ell(ctx, fx - 1.4, fy - 1.4, 1.4, 1.2); ctx.fill();
  }
  ctx.restore();

  // coffee mug
  drawMug(ctx, cx + 36, cy + 26, 0.7);
  // laptop
  ctx.save();
  ctx.translate(cx - 34, cy + 24);
  ctx.rotate(0.12);
  ctx.fillStyle = '#3a4149';
  rr(ctx, -14, -11, 28, 22, 3); ctx.fill();
  ctx.fillStyle = '#1b2432';
  rr(ctx, -11, -8, 22, 15, 1.5); ctx.fill();
  ctx.fillStyle = '#d7d9dc';
  rr(ctx, -14, 9, 28, 4, 1.5); ctx.fill();
  ctx.restore();
}

function drawStool(ctx, it) {
  const { x, y, w, h } = it;
  const cx = x + w / 2, cy = y + h / 2;
  const rr2 = Math.min(w, h) / 2;

  ctx.save();
  const g = ctx.createRadialGradient(cx + 2, cy + 4, 2, cx + 2, cy + 4, rr2);
  g.addColorStop(0, 'rgba(20,16,12,0.30)');
  g.addColorStop(1, 'rgba(20,16,12,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(cx + 2, cy + 4, rr2, rr2 * 0.8, 0, 0, TAU); ctx.fill();
  ctx.restore();

  // metal ring
  ctx.fillStyle = '#3a4149';
  ell(ctx, cx, cy, rr2, rr2 * 0.9); ctx.fill();

  // wooden seat
  const sg = ctx.createRadialGradient(cx - 5, cy - 4, 3, cx, cy, rr2 * 0.85);
  sg.addColorStop(0, '#dcc094');
  sg.addColorStop(1, '#b1895a');
  ctx.fillStyle = sg;
  ell(ctx, cx, cy, rr2 * 0.82, rr2 * 0.74); ctx.fill();

  ctx.strokeStyle = 'rgba(110,80,45,0.5)';
  ctx.lineWidth = 1.2;
  ell(ctx, cx, cy, rr2 * 0.82, rr2 * 0.74); ctx.stroke();

  // grain rings
  ctx.strokeStyle = 'rgba(130,95,55,0.25)';
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr2 * 0.82 * (i / 3), rr2 * 0.74 * (i / 3), 0, 0, TAU);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ell(ctx, cx - rr2 * 0.3, cy - rr2 * 0.3, rr2 * 0.2, rr2 * 0.15);
  ctx.fill();
}

function drawTrash(ctx, it) {
  const { x, y, w, h } = it;
  const cx = x + w / 2, cy = y + h / 2;
  ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = '#000';
  ell(ctx, cx + 1, cy + h * 0.32, w * 0.42, h * 0.16); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#8d949b';
  ell(ctx, cx, cy, w * 0.42, h * 0.4); ctx.fill();
  ctx.fillStyle = '#a8afb6';
  ell(ctx, cx, cy - 2, w * 0.34, h * 0.3); ctx.fill();
  ctx.fillStyle = '#5f666d';
  ell(ctx, cx, cy - 2, w * 0.16, h * 0.14); ctx.fill();
}

function drawBin(ctx, it) {
  drawTrash(ctx, it);
}

function drawHighTable(ctx, it) {
  const { x, y, w, h } = it;
  shadowed(ctx, { blur: 16, oy: 8 }, () => {
    rr(ctx, x, y, w, h, 16);
    ctx.fillStyle = '#b08a58';
    ctx.fill();
  });
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = vgrad(ctx, 0, y, y + h, [[0, '#efe0c4'], [1, '#cbaa7b']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,88,50,0.4)';
  ctx.lineWidth = 1.5;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 16);
  ctx.stroke();

  // two laptops + coffees
  for (const [lx, rot] of [[x + 30, -0.14], [x + 78, 0.1]]) {
    ctx.save();
    ctx.translate(lx, y + 30);
    ctx.rotate(rot);
    ctx.fillStyle = '#3a4149';
    rr(ctx, -13, -10, 26, 20, 3); ctx.fill();
    ctx.fillStyle = '#2c4a6b';
    rr(ctx, -10, -7, 20, 14, 1.5); ctx.fill();
    ctx.fillStyle = 'rgba(160,200,240,0.45)';
    rr(ctx, -8, -5, 9, 3, 1); ctx.fill();
    ctx.fillStyle = '#d7d9dc';
    rr(ctx, -13, 8, 26, 4, 1.5); ctx.fill();
    ctx.restore();
  }
  drawMug(ctx, x + 22, y + h - 20, 0.8);
  drawMug(ctx, x + w - 24, y + h - 22, 0.2);
}

function drawPoster(ctx, it) {
  const { x, y, w, h, art } = it;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(x + 3, y + 3, w, h);

  ctx.fillStyle = '#2c3238';
  rr(ctx, x, y, w, h, 2);
  ctx.fill();

  const pad = 2.5;
  const ix = x + pad, iy = y + pad, iw = w - pad * 2, ih = h - pad * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();

  if (art === 0) {
    ctx.fillStyle = '#e8dfd0';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = '#c96f4a';
    ctx.beginPath(); ctx.arc(ix + iw * 0.5, iy + ih * 0.38, iw * 0.42, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3f6d7a';
    ctx.fillRect(ix, iy + ih * 0.62, iw, ih * 0.14);
  } else if (art === 1) {
    ctx.fillStyle = '#2f4a52';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.strokeStyle = 'rgba(240,220,190,0.7)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(ix + iw / 2, iy + ih / 2, 8 + i * 6, 0.4, 2.4);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#f2ede2';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = '#c96f4a';
    ctx.beginPath();
    ctx.moveTo(ix + 4, iy + ih - 4);
    ctx.lineTo(ix + 18, iy + 4);
    ctx.lineTo(ix + 32, iy + ih - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3f6d7a';
    ctx.fillRect(ix + 36, iy + 3, iw - 40, ih - 6);
  }
  ctx.restore();
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────
//  Player
// ─────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────
//  Character
// ─────────────────────────────────────────────────────────────
const DEFAULT_APP = defaultAppearance();

function hex2rgb(h) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((ch) => ch + ch).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function tint(hex, a) {
  const c = hex2rgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function mix(hex, target, amt) {
  const a = hex2rgb(hex);
  const b = hex2rgb(target);
  const f = (i) => Math.round(a[i] + (b[i] - a[i]) * amt);
  return `rgb(${f(0)},${f(1)},${f(2)})`;
}

const lighten = (h, a) => mix(h, '#ffffff', a);
const darken = (h, a) => mix(h, '#000000', a);

/** A capsule between two points. */
function limb(ctx, x1, y1, x2, y2, w, color) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 0.01;
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.fillStyle = color;
  rr(ctx, -w * 0.45, -w / 2, len + w * 0.9, w, w / 2);
  ctx.fill();
  ctx.restore();
}

function drawHead(ctx, px, py, angle, app, skin, hair, t, seed) {
  const r = 9.0;
  const style = app.hair | 0;
  const acc = app.acc | 0;
  const bald = style === 6;
  const faceAmt = Math.pow(clamp(Math.sin(angle), 0, 1), 1.45);
  const rot = angle + Math.PI / 2;

  // ── skull, hair and ears — these rotate with the facing ──
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(rot);

  // neck
  ctx.fillStyle = skin.s;
  ell(ctx, 0, r * 0.7, r * 0.46, r * 0.4);
  ctx.fill();

  // ears
  ctx.fillStyle = skin.c;
  ell(ctx, -r * 0.97, 0.15, 2.4, 3.1);
  ctx.fill();
  ell(ctx, r * 0.97, 0.15, 2.4, 3.1);
  ctx.fill();
  ctx.strokeStyle = tint('#000000', 0.12);
  ctx.lineWidth = 0.7;
  ell(ctx, -r * 0.97, 0.15, 1.2, 1.8);
  ctx.stroke();
  ell(ctx, r * 0.97, 0.15, 1.2, 1.8);
  ctx.stroke();

  // hair volume behind the head
  if (style === 4) {
    ctx.fillStyle = hair.c;
    ell(ctx, 0, r * 0.6, r * 1.02, r * 1.1);
    ctx.fill();
    ctx.fillStyle = tint(hair.h, 0.4);
    ell(ctx, -r * 0.34, r * 0.48, r * 0.28, r * 0.66);
    ctx.fill();
  }
  if (style === 5) {
    ctx.fillStyle = darken(hair.c, 0.1);
    ctx.beginPath();
    ctx.arc(0, r * 0.92, r * 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = tint(hair.h, 0.5);
    ctx.beginPath();
    ctx.arc(-r * 0.12, r * 0.85, r * 0.26, 0, TAU);
    ctx.fill();
  }
  if (style === 3) {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      ctx.fillStyle = i % 2 ? hair.c : darken(hair.c, 0.12);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, r * 0.34, 0, TAU);
      ctx.fill();
    }
  }

  // skull
  ctx.fillStyle = bald ? skin.c : hair.c;
  ctx.beginPath();
  ctx.arc(0, 0, bald ? r : r * 1.03, 0, TAU);
  ctx.fill();

  if (bald) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ell(ctx, -r * 0.28, -r * 0.3, r * 0.4, r * 0.26);
    ctx.fill();
  } else if (style === 2) {
    // buzz
    ctx.fillStyle = tint('#000000', 0.12);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const rr2 = r * (0.55 + (i % 3) * 0.12);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr2, Math.sin(a) * rr2, 0.7, 0, TAU);
      ctx.fill();
    }
  } else if (style === 1) {
    // fade — shaved sides
    ctx.fillStyle = skin.c;
    ell(ctx, -r * 1.0, 0, r * 0.26, r * 0.62);
    ctx.fill();
    ell(ctx, r * 1.0, 0, r * 0.26, r * 0.62);
    ctx.fill();
    ctx.fillStyle = tint('#000000', 0.07);
    ell(ctx, -r * 0.86, 0, r * 0.1, r * 0.48);
    ctx.fill();
    ell(ctx, r * 0.86, 0, r * 0.1, r * 0.48);
    ctx.fill();
  }

  // hair sheen (toward the back of the head)
  if (!bald) {
    ctx.fillStyle = tint(hair.h, 0.5);
    ell(ctx, -r * 0.16, r * 0.42, r * 0.34, r * 0.14);
    ctx.fill();
  }

  // rim light + outline
  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.4, Math.PI * 1.08, Math.PI * 1.52);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(24,18,14,0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, bald ? r : r * 1.03, 0, TAU);
  ctx.stroke();

  ctx.restore();

  // ── hats sit on the skull, under the face ──
  if (acc === 3) {
    const capCol = darken(SHIRTS[app.shirt] || SHIRTS[0], 0.22);
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = capCol;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.06, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = tint('#000000', 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.06, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = lighten(capCol, 0.28);
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, r * 0.16, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (acc === 4) {
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = '#37535f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.07, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.07, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#4d6f7c';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ── face: always upright, only its anchor follows the facing ──
  if (faceAmt > 0.03) {
    const fx = px + Math.cos(angle) * r * 0.30;
    const fy = py + Math.sin(angle) * r * 0.30;

    ctx.save();
    ctx.globalAlpha = faceAmt;
    ctx.translate(fx, fy);

    // cheeks
    ctx.fillStyle = skin.c;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.60, r * 0.55, 0, 0, TAU);
    ctx.fill();

    // jaw shading
    ctx.fillStyle = tint(skin.s, 0.26);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.3, r * 0.4, r * 0.14, 0, 0, TAU);
    ctx.fill();

    // brim / beanie cuff over the forehead
    if (acc === 3) {
      ctx.fillStyle = darken(SHIRTS[app.shirt] || SHIRTS[0], 0.36);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.5, r * 0.74, r * 0.17, 0, 0, TAU);
      ctx.fill();
    }
    if (acc === 4) {
      ctx.fillStyle = '#4d6f7c';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.47, r * 0.62, r * 0.19, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.47, r * 0.62, r * 0.19, 0, 0, TAU);
      ctx.stroke();
    }

    // eyes
    const blink = ((t * 0.55 + seed * 1.7) % 4.4) > 4.25;
    const eyeY = -r * 0.12;
    ctx.fillStyle = '#2b2220';
    if (blink) {
      ctx.fillRect(-r * 0.36, eyeY, r * 0.24, 0.9);
      ctx.fillRect(r * 0.12, eyeY, r * 0.24, 0.9);
    } else {
      ell(ctx, -r * 0.25, eyeY, 1.05, 1.35);
      ctx.fill();
      ell(ctx, r * 0.25, eyeY, 1.05, 1.35);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-r * 0.28, eyeY - 0.5, 0.4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.22, eyeY - 0.5, 0.4, 0, TAU);
      ctx.fill();
    }

    // nose
    ctx.fillStyle = tint(skin.s, 0.5);
    ell(ctx, 0, r * 0.1, 0.8, 1.05);
    ctx.fill();

    // mouth
    if (faceAmt > 0.45) {
      ctx.strokeStyle = 'rgba(150,88,74,0.5)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, r * 0.2, 1.9, 0.4, Math.PI - 0.4);
      ctx.stroke();
    }

    // glasses
    if (acc === 1) {
      ctx.strokeStyle = 'rgba(34,32,30,0.9)';
      ctx.lineWidth = 1.1;
      rr(ctx, -r * 0.5, eyeY - r * 0.15, r * 0.4, r * 0.3, 1.4);
      ctx.stroke();
      rr(ctx, r * 0.1, eyeY - r * 0.15, r * 0.4, r * 0.3, 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, eyeY);
      ctx.lineTo(r * 0.1, eyeY);
      ctx.moveTo(-r * 0.5, eyeY - r * 0.1);
      ctx.lineTo(-r * 0.72, eyeY - r * 0.04);
      ctx.moveTo(r * 0.5, eyeY - r * 0.1);
      ctx.lineTo(r * 0.72, eyeY - r * 0.04);
      ctx.stroke();
      ctx.fillStyle = 'rgba(180,220,240,0.22)';
      rr(ctx, -r * 0.48, eyeY - r * 0.13, r * 0.36, r * 0.26, 1.2);
      ctx.fill();
      rr(ctx, r * 0.12, eyeY - r * 0.13, r * 0.36, r * 0.26, 1.2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ── headphones wrap the skull ──
  if (acc === 2) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.strokeStyle = '#23272e';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0.05, Math.PI - 0.05);
    ctx.stroke();
    ctx.fillStyle = '#23272e';
    rr(ctx, -r * 1.18, -r * 0.3, 4.8, 9, 2.6);
    ctx.fill();
    rr(ctx, r * 1.18 - 4.8, -r * 0.3, 4.8, 9, 2.6);
    ctx.fill();
    ctx.fillStyle = '#3d444d';
    rr(ctx, -r * 1.12, -r * 0.22, 3.4, 5.6, 1.8);
    ctx.fill();
    rr(ctx, r * 1.12 - 3.4, -r * 0.22, 3.4, 5.6, 1.8);
    ctx.fill();
    ctx.restore();
  }
}

export function drawPlayer(ctx, p) {
  const app = p.app || DEFAULT_APP;
  const skin = SKINS[app.skin] || SKINS[0];
  const hair = HAIR_COLORS[app.hairColor] || HAIR_COLORS[0];
  const shirt = SHIRTS[app.shirt] || SHIRTS[0];
  const pants = PANTS[app.pants] || PANTS[0];
  const build = BUILDS[app.build] || BUILDS[1];
  const style = app.shirtStyle | 0;
  const acc = app.acc | 0;

  const x = p.x;
  const y = p.y;
  const angle = p.angle ?? Math.PI / 2;
  const walk = Math.min(1, p.walk || 0);
  const run = p.run || 0;
  const phase = p.phase || 0;
  const t = p.t || 0;
  const seed = p.seed || 0;

  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const at = (side, fwd, lift) => ({
    x: x + side * -s + fwd * c,
    y: y + side * c + fwd * s - lift,
  });

  const seat = !!p.seated;
  const step = seat ? 0 : Math.sin(phase);
  const bob = seat ? 0 : Math.abs(step) * (0.8 + run * 1.5) * walk
    + Math.sin(t * 1.6 + seed) * 0.45 * (1 - walk);
  const lean = seat ? 0 : run * 2.6 + walk * 0.5;
  const stride = seat ? 0 : (4.4 + run * 3.4) * walk;
  const sw = 27 * build.w;
  const dp = 16.5 * build.d;
  const torsoLift = seat ? 18.5 : 21.5;
  const headLift = seat ? 31.5 : 34.5;

  // ── shadow ────────────────────────────────────────────────
  const shR = 14 + run * 2;
  const sg = ctx.createRadialGradient(x + 1, y + 2.5, 1, x + 1, y + 2.5, shR + 8);
  sg.addColorStop(0, 'rgba(20,15,10,0.42)');
  sg.addColorStop(0.5, 'rgba(20,15,10,0.20)');
  sg.addColorStop(1, 'rgba(20,15,10,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 2.5, shR + 6, 8.5 + run, 0, 0, TAU);
  ctx.fill();

  // ── legs ──────────────────────────────────────────────────
  if (seat) {
    for (const side of [-1, 1]) {
      const hip = at(side * 5.0 * build.w, 0.5, 14);
      const knee = at(side * 5.8 * build.w, 9.5, 11);
      const foot = at(side * 5.6 * build.w, 14.5, 2.6);

      limb(ctx, hip.x, hip.y, knee.x, knee.y, 7.6, darken(pants, 0.08));
      limb(ctx, knee.x, knee.y, foot.x, foot.y, 6.4, darken(pants, 0.22));

      ctx.save();
      ctx.translate(foot.x, foot.y);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = '#e8e5de';
      ell(ctx, 0, 0, 3.2, 4.3);
      ctx.fill();
      ctx.fillStyle = '#c5c1b8';
      ell(ctx, 0, -2.5, 2.3, 1.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ell(ctx, -0.9, -1.1, 1.0, 1.6);
      ctx.fill();
      ctx.restore();
    }
  } else {
    for (const side of [-1, 1]) {
      const swing = step * stride * side;
      const hip = at(side * 5.4 * build.w, lean * 0.25, 15);
      const foot = at(side * 6.2 * build.w, swing + lean * 0.5, 2.4);
      limb(ctx, hip.x, hip.y, foot.x, foot.y, 6, darken(pants, 0.12));

      ctx.save();
      ctx.translate(foot.x, foot.y);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = '#e8e5de';
      ell(ctx, 0, 0, 3.2, 4.3);
      ctx.fill();
      ctx.fillStyle = '#c5c1b8';
      ell(ctx, 0, -2.5, 2.3, 1.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ell(ctx, -0.9, -1.1, 1.0, 1.6);
      ctx.fill();
      ctx.restore();
    }
  }

  // ── hood behind the torso ─────────────────────────────────
  if (style === 2) {
    const back = at(0, lean - dp * 0.4, torsoLift + 1.5 + bob);
    ctx.save();
    ctx.translate(back.x, back.y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = darken(shirt, 0.22);
    ell(ctx, 0, 3.6, sw * 0.33, 5.4);
    ctx.fill();
    ctx.restore();
  }

  // ── torso ─────────────────────────────────────────────────
  const tc = at(0, lean, torsoLift + bob);
  ctx.save();
  ctx.translate(tc.x, tc.y);
  ctx.rotate(angle + Math.PI / 2);

  rr(ctx, -sw / 2, -dp / 2, sw, dp, dp / 2);
  const bodyGrad = ctx.createLinearGradient(0, -dp / 2, 0, dp / 2);
  bodyGrad.addColorStop(0, lighten(shirt, 0.24));
  bodyGrad.addColorStop(0.45, shirt);
  bodyGrad.addColorStop(1, darken(shirt, 0.26));
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(22,17,13,0.38)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // soft shading on the far half
  ctx.save();
  rr(ctx, -sw / 2, -dp / 2, sw, dp, dp / 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ell(ctx, 0, dp * 0.62, sw * 0.56, dp * 0.4);
  ctx.fill();
  ctx.restore();

  // ambient occlusion under the head
  ctx.save();
  rr(ctx, -sw / 2, -dp / 2, sw, dp, dp / 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ell(ctx, 0, 0, sw * 0.36, dp * 0.5);
  ctx.fill();
  ctx.restore();

  if (style === 1) {
    ctx.strokeStyle = tint('#000000', 0.22);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -dp * 0.08);
    ctx.lineTo(0, dp * 0.44);
    ctx.stroke();
    ctx.fillStyle = lighten(shirt, 0.5);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0 + i * 2.2, 0.75, 0, TAU);
      ctx.fill();
    }
  } else if (style === 2) {
    ctx.strokeStyle = lighten(shirt, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-2.2, -dp * 0.05);
    ctx.lineTo(-2.9, dp * 0.24);
    ctx.moveTo(2.2, -dp * 0.05);
    ctx.lineTo(2.9, dp * 0.24);
    ctx.stroke();
  }

  if (acc === 5) {
    ctx.strokeStyle = '#c9483c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.4, -dp * 0.1);
    ctx.lineTo(0, dp * 0.28);
    ctx.lineTo(3.4, -dp * 0.1);
    ctx.stroke();
    ctx.fillStyle = '#f2efe6';
    rr(ctx, -2.3, dp * 0.24, 4.6, 3.4, 0.9);
    ctx.fill();
    ctx.fillStyle = '#3f6d8a';
    rr(ctx, -1.5, dp * 0.3, 3, 1.2, 0.4);
    ctx.fill();
  }

  ctx.restore();

  // shadow the head casts on the shoulders
  {
    const sx = tc.x;
    const sy = tc.y - 2;
    const g2 = ctx.createRadialGradient(sx, sy, 1, sx, sy, sw * 0.52);
    g2.addColorStop(0, 'rgba(0,0,0,0.26)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sw * 0.52, dp * 0.62, 0, 0, TAU);
    ctx.fill();
  }

  // ── arms ──────────────────────────────────────────────────
  const armSwing = seat ? 0 : -step * stride * 0.72;
  for (const side of [-1, 1]) {
    const swing = armSwing * side;
    const shoulder = at(side * (sw / 2 + 0.2), lean, (seat ? 21.5 : 24.5) + bob);
    const hand = at(
      side * (sw / 2 + 3.6),
      seat ? 9.5 : swing + 2.4 + lean,
      (seat ? 15 : 16.5) + bob,
    );
    limb(ctx, shoulder.x, shoulder.y, hand.x, hand.y, 5.8, darken(shirt, 0.04));

    // cuff + hand
    ctx.fillStyle = darken(shirt, 0.28);
    ell(ctx, hand.x, hand.y, 3, 3);
    ctx.fill();
    ctx.fillStyle = skin.c;
    ell(ctx, hand.x, hand.y - 0.5, 2.2, 2.2);
    ctx.fill();
  }

  // ── head ──────────────────────────────────────────────────
  const hc = at(0, lean * 1.1, headLift + bob * 1.1);
  drawHead(ctx, hc.x, hc.y, angle, app, skin, hair, t, seed);
}

// ─────────────────────────────────────────────────────────────
//  Door / prompt / highlight
// ─────────────────────────────────────────────────────────────
export function drawDoor(ctx, d) {
  const slack = d.open;
  const x = lerp(d.x, d.x + d.w, slack);

  // track
  ctx.fillStyle = 'rgba(90,100,105,0.35)';
  ctx.fillRect(d.x - 4, d.y + d.h - 2, d.w * 2 + 8, 2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, d.y + 1, d.w, d.h);
  ctx.clip();

  ctx.fillStyle = 'rgba(180,215,230,0.5)';
  ctx.fillRect(x, d.y + 1, d.w, d.h);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 14, d.y + d.h + 2);
  ctx.lineTo(x + 40, d.y);
  ctx.stroke();
  ctx.restore();

  // frame
  ctx.strokeStyle = 'rgba(110,124,132,0.95)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, d.y + 2, d.w - 2, d.h - 2);

  // handle
  ctx.fillStyle = '#c3cbd2';
  rr(ctx, x + 8, d.y + 3, 4, 7, 2);
  ctx.fill();
}

export function drawHighlight(ctx, r, t) {
  const pulse = 0.5 + Math.sin(t * 4) * 0.5;
  ctx.save();
  ctx.strokeStyle = `rgba(240, 190, 110, ${0.35 + pulse * 0.35})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.lineDashOffset = -t * 22;
  rr(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 6);
  ctx.stroke();
  ctx.restore();
}

export function drawPrompt(ctx, x, y, label, t, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.font = '600 13px Inter, system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  const keyW = 20;
  const padX = 11;
  const gap = 8;
  const totalW = keyW + gap + tw + padX * 2;
  const hgt = 30;
  const bx = -totalW / 2;
  const by = -hgt;
  const lift = Math.sin(t * 3) * 1.5;

  ctx.translate(0, lift);

  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  rr(ctx, bx, by, totalW, hgt, 9);
  ctx.fillStyle = 'rgba(24,21,18,0.9)';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = 'rgba(240,190,110,0.45)';
  ctx.lineWidth = 1;
  rr(ctx, bx + 0.5, by + 0.5, totalW - 1, hgt - 1, 9);
  ctx.stroke();

  // key badge
  rr(ctx, bx + padX - 2, by + 6, keyW, hgt - 12, 5);
  ctx.fillStyle = 'rgba(240,190,110,0.95)';
  ctx.fill();
  ctx.fillStyle = '#241a0c';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', bx + padX - 2 + keyW / 2, by + hgt / 2 + 0.5);

  ctx.fillStyle = '#f4efe5';
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, bx + padX + keyW + gap - 2, by + hgt / 2 + 0.5);

  ctx.restore();
}

/** Small green "someone is talking" indicator. */
export function drawTalking(ctx, x, y, t, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const p = 0.5 + Math.sin(t * 9) * 0.5;
  ctx.strokeStyle = `rgba(130, 232, 155, ${0.35 + p * 0.45})`;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 3.5 + i * 3, -0.75, 0.75);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(130, 232, 155, 0.9)';
  ctx.beginPath();
  ctx.arc(-0.5, 0, 1.6, 0, TAU);
  ctx.fill();

  ctx.restore();
}

export function drawNameTag(ctx, x, y, name, color, scale = 1) {
  if (!name) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.font = '600 10.5px Inter, system-ui, sans-serif';
  const tw = ctx.measureText(name).width;
  const dot = 6;
  const gap = 6;
  const padX = 9;
  const w = padX * 2 + dot + gap + tw;
  const h = 18;

  rr(ctx, -w / 2, -h, w, h, 6);
  ctx.fillStyle = 'rgba(19,16,14,0.74)';
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  rr(ctx, -w / 2 + 0.6, -h + 0.6, w - 1.2, h - 1.2, 6);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-w / 2 + padX + dot / 2, -h / 2, dot / 2, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#f2ede4';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, -w / 2 + padX + dot + gap, -h / 2 + 0.5);

  ctx.restore();
}

export function drawSteam(ctx, x, y, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.35 + i / 3) % 1;
    const yy = y - p * 26;
    const alpha = (1 - p) * 0.16;
    const rad = 3 + p * 6;
    const g = ctx.createRadialGradient(x, yy, 0, x, yy, rad);
    g.addColorStop(0, `rgba(255,235,215,${alpha})`);
    g.addColorStop(1, 'rgba(255,235,215,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + Math.sin(p * 6 + i) * 3, yy, rad, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}


// ?? Upgrade props (drawn dynamically based on sim inventory) ?????????
export function drawUpgradeProps(ctx, inv = [], time = 0) {
  const has = (id) => inv.includes(id);

  // Better Coffee Machine (upgrade near kitchen coffee machine)
  if (has('coffee2')) {
    const x = 1728, y = 650, w = 52, h = 62;
    shadowed(ctx, { blur: 10, oy: 5 }, () => { rr(ctx,x,y,w,h,6); ctx.fillStyle='#2a2f36'; ctx.fill(); });
    rr(ctx,x,y,w,h,6); ctx.fillStyle=vgrad(ctx,0,y,y+h,[[0,'#6b7682'],[0.5,'#3e4650'],[1,'#23282f']]); ctx.fill();
    ctx.fillStyle=vgrad(ctx,0,y,y+12,[[0,'#f2f6f8'],[0.5,'#c7ced5'],[1,'#8c959d']]); rr(ctx,x+4,y+4,w-8,10,3); ctx.fill();
    // display
    ctx.fillStyle='#1a2a1f'; rr(ctx,x+10,y+20,w-20,14,3); ctx.fill();
    ctx.fillStyle='#7dffad'; ctx.font='bold 8px monospace'; ctx.fillText('PREMIUM', x+10, y+30);
    // cup
    ctx.fillStyle='#f6f4f0'; ell(ctx,x+w/2,y+h-6,6,4.5); ctx.fill();
    ctx.fillStyle='#6a3b24'; ell(ctx,x+w/2,y+h-7,4.5,2.8); ctx.fill();
    // steam
    ctx.strokeStyle='rgba(255,255,255,0.45)'; ctx.lineWidth=1.2;
    for(let i=0;i<3;i++){ const sx=x+w/2-8+i*8; const sy=y+h-18-Math.sin(time*0.003+i)*3; ctx.beginPath(); ctx.moveTo(sx,sy); ctx.quadraticCurveTo(sx+3,sy-6,sx,sy-12); ctx.stroke(); }
    // label
    ctx.fillStyle='rgba(232,178,94,0.9)'; ctx.font='9px sans-serif'; ctx.fillText('UPGRADED', x-2, y-6);
  }

  // Office Plant deluxe (extra plant near lounge)
  if (has('plant')) {
    const x = 520, y = 1015;
    shadowed(ctx,{blur:8,oy:4},()=>{ ell(ctx,x+22,y+38,20,8); ctx.fillStyle='#b06a4a'; ctx.fill(); });
    ctx.fillStyle=vgrad(ctx,0,y+18,y+44,[[0,'#d08a62'],[1,'#8f4e37']]); rr(ctx,x+6,y+18,32,22,4); ctx.fill();
    ctx.fillStyle='#2f6a45'; for(let i=0;i<7;i++){ const a=(i/7)*Math.PI*2; ell(ctx,x+22+Math.cos(a)*12, y+8+Math.sin(a)*8, 10, 7); ctx.fill(); }
    ctx.fillStyle='#6fc289'; for(let i=0;i<5;i++){ const a=(i/5)*Math.PI*2; ell(ctx,x+22+Math.cos(a)*7, y+6+Math.sin(a)*5, 8, 5); ctx.fill(); }
    ctx.fillStyle='#8fe0a8'; ell(ctx,x+22,y+4,6,5); ctx.fill();
    ctx.fillStyle='rgba(120,200,140,0.9)'; ctx.font='9px sans-serif'; ctx.fillText('PLANT+', x+2, y-6);
  }

  // Faster Office PC glow on first desk
  if (has('pc2')) {
    const x = 120, y = 190; // approx desk monitor area
    ctx.save();
    ctx.globalAlpha = 0.18 + Math.sin(time*0.004)*0.05;
    ctx.fillStyle = '#7dd3fc';
    ell(ctx, x+70, y+30, 70, 40); ctx.fill();
    ctx.restore();
    ctx.fillStyle='#7dd3fc'; ctx.font='bold 9px sans-serif'; ctx.fillText('FAST PC', x+44, y-6);
    // little RGB strip on desk
    ctx.fillStyle = hgrad(ctx, x+24, x+144, y+76, [[0,'#ff6b6b'],[0.33,'#7dffad'],[0.66,'#7dd3fc'],[1,'#c084fc']]);
    rr(ctx,x+24,y+76,120,4,2); ctx.fill();
  }

  // Ergo chair indicator near desk 1
  if (has('chair2')) {
    const x = 150, y = 292;
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#e8c98a';
    ell(ctx, x+30, y+30, 34, 26); ctx.fill();
    ctx.restore();
    ctx.fillStyle='#e8c98a'; ctx.font='9px sans-serif'; ctx.fillText('ERGO', x+16, y+74);
  }

  // Server rack in top-right corner
  if (has('server')) {
    const x = 1820, y = 620, w = 54, h = 110;
    shadowed(ctx,{blur:10,oy:6},()=>{ rr(ctx,x,y,w,h,4); ctx.fillStyle='#1a1f26'; ctx.fill(); });
    rr(ctx,x,y,w,h,4); ctx.fillStyle=vgrad(ctx,0,y,y+h,[[0,'#4b5563'],[0.5,'#2a3038'],[1,'#171b20']]); ctx.fill();
    ctx.fillStyle='#0f1318'; rr(ctx,x+5,y+6,w-10,h-12,3); ctx.fill();
    for(let i=0;i<8;i++){
      const ly = y+12+i*11;
      ctx.fillStyle = i%3===0 ? '#1f2937' : '#263241';
      rr(ctx,x+8,ly,w-16,8,2); ctx.fill();
      ctx.fillStyle = (Math.sin(time*0.005+i)>0) ? '#7dffad' : '#3b82f6';
      ctx.fillRect(x+12, ly+3, 3, 3);
      ctx.fillStyle = (Math.sin(time*0.007+i*1.3)>0) ? '#fbbf24' : '#1f2937';
      ctx.fillRect(x+17, ly+3, 3, 3);
    }
    ctx.fillStyle='rgba(125,211,252,0.9)'; ctx.font='bold 9px sans-serif'; ctx.fillText('SERVER', x+4, y-6);
    // glow
    ctx.save(); ctx.globalAlpha=0.08+Math.sin(time*0.003)*0.03; ctx.fillStyle='#60a5fa'; ell(ctx,x+w/2,y+h/2,55,75); ctx.fill(); ctx.restore();
  }
}
