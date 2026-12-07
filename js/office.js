// ─────────────────────────────────────────────────────────────
//  Layout of the office. Pure data — no drawing here.
// ─────────────────────────────────────────────────────────────

export const WORLD = { w: 1760, h: 1120, wall: 26 };

export function buildOffice() {
  const items = [];        // everything that gets drawn
  const solids = [];       // axis aligned collision boxes
  const interactables = []; // things the player can use with E
  const glass = [];        // glass partitions (drawn, solid)
  const lights = [];       // soft pools of ceiling light
  const seats = [];        // places the player can sit

  const add = (o, solid = true) => {
    items.push(o);
    if (solid) solids.push({ x: o.x, y: o.y, w: o.w, h: o.h, kind: o.type });
    return o;
  };

  let seatN = 0;
  const addSeat = (x, y, angle, kind, msg) => {
    const s = { id: 'seat' + (seatN++), x, y, angle, kind, msg };
    seats.push(s);
    return s;
  };

  const wall = (x, y, w, h) => solids.push({ x, y, w, h, kind: 'wall' });

  // ── outer shell ────────────────────────────────────────────
  const W = WORLD.w, H = WORLD.h, T = WORLD.wall;
  wall(0, 0, W, T);
  wall(0, H - T, W, T);
  wall(0, 0, T, H);
  wall(W - T, 0, T, H);

  // ── meeting room: glass box, top right ─────────────────────
  glass.push({ x: 1180, y: T, w: 12, h: 450 });
  glass.push({ x: 1180, y: 476, w: 90, h: 12 });

  // door gap 1270 → 1390
  glass.push({ x: 1390, y: 476, w: 344, h: 12 });
  for (const g of glass) solids.push({ ...g, kind: 'glass' });

  const door = {
    x: 1270, y: 476, w: 120, h: 12,
    open: 0, target: 0, cx: 1330, cy: 482,
    label: 'Slide the meeting room door',
  };

  // ── open office desks ──────────────────────────────────────
  const clusterXs = [360, 660, 960];
  const clusterYs = [300, 690];
  let deskIdx = 0;

  for (const cy of clusterYs) {
    for (const cx of clusterXs) {
      // upper desk (chair above)
      const deskA = add({ type: 'desk', x: cx, y: cy, w: 150, h: 62, chair: 'top', seed: deskIdx * 7 + 1 });
      const chairA = add({ type: 'chair', x: cx + 53, y: cy - 46, w: 44, h: 42, face: 'down', accent: deskIdx % 4 === 1 });
      const seatA = addSeat(cx + 75, cy - 25, Math.PI / 2, 'desk', 'You sit down and get to work.');
      deskA.seatId = seatA.id;
      chairA.seatId = seatA.id;

      // lower desk (chair below)
      const deskB = add({ type: 'desk', x: cx, y: cy + 88, w: 150, h: 62, chair: 'bottom', seed: deskIdx * 7 + 4 });
      const chairB = add({ type: 'chair', x: cx + 53, y: cy + 88 + 62 + 6, w: 44, h: 42, face: 'up', accent: deskIdx % 4 === 2 });
      const seatB = addSeat(cx + 75, cy + 88 + 62 + 6 + 21, -Math.PI / 2, 'desk', 'You sit down and get to work.');
      deskB.seatId = seatB.id;
      chairB.seatId = seatB.id;

      deskIdx++;
    }
  }

  // ── left wall: whiteboard, cabinets, printer ───────────────
  add({ type: 'whiteboard', x: 26, y: 190, w: 14, h: 300 }, false);
  add({ type: 'poster', x: 26, y: 60, w: 12, h: 100, art: 0 }, false);
  add({ type: 'poster', x: 26, y: 520, w: 12, h: 92, art: 1 }, false);
  add({ type: 'cabinet', x: 26, y: 660, w: 56, h: 92 });
  add({ type: 'cabinet', x: 26, y: 782, w: 56, h: 92 });
  add({ type: 'printer', x: 110, y: 560, w: 92, h: 68 });

  // top wall bookshelves
  add({ type: 'shelf', x: 300, y: 26, w: 320, h: 46, seed: 3 });
  add({ type: 'shelf', x: 720, y: 26, w: 300, h: 46, seed: 8 });
  add({ type: 'poster', x: 646, y: 26, w: 56, h: 14, art: 2 }, false);

  // ── lounge, bottom left ────────────────────────────────────
  add({ type: 'rug', x: 44, y: 848, w: 300, h: 226 }, false);
  const sofa = add({ type: 'sofa', x: 58, y: 1006, w: 178, h: 64, face: 'up' });
  sofa.seatId = addSeat(58 + 92, 1006 + 38, -Math.PI / 2, 'sofa', 'You sink into the sofa.').id;
  add({ type: 'coffeetable', x: 104, y: 902, w: 96, h: 56 });
  const armchair = add({ type: 'armchair', x: 240, y: 930, w: 68, h: 66, face: 'left' });
  armchair.seatId = addSeat(240 + 27, 930 + 43, Math.PI, 'armchair', 'The armchair hugs back.').id;

  // ── entrance (bottom wall, closed) ─────────────────────────
  add({ type: 'entrance', x: 780, y: H - T, w: 130, h: T }, false);
  add({ type: 'mat', x: 778, y: 1032, w: 134, h: 58 }, false);

  // ── meeting room interior ─────────────────────────────────
  add({ type: 'meetingtable', x: 1290, y: 165, w: 340, h: 150 });
  const chairXs = [1318, 1424, 1530];
  for (const x of chairXs) {
    const c = add({ type: 'confchair', x, y: 108, w: 58, h: 52, face: 'down' });
    c.seatId = addSeat(x + 29, 108 + 26, Math.PI / 2, 'meeting', 'You take a seat at the meeting.').id;
  }
  for (const x of chairXs) {
    const c = add({ type: 'confchair', x, y: 320, w: 58, h: 52, face: 'up' });
    c.seatId = addSeat(x + 29, 320 + 26, -Math.PI / 2, 'meeting', 'You take a seat at the meeting.').id;
  }
  add({ type: 'tv', x: W - T - 6, y: 190, w: 12, h: 140 }, false);
  add({ type: 'board', x: 1300, y: 26, w: 220, h: 14 }, false);

  // ── kitchen / break area, bottom right ────────────────────
  add({ type: 'counter', x: 1666, y: 620, w: 68, h: 380 });
  add({ type: 'counter', x: 1150, y: 1010, w: 516, h: 84 });
  add({ type: 'coffeemachine', x: 1680, y: 652, w: 44, h: 54 });
  add({ type: 'sink', x: 1686, y: 746, w: 40, h: 42 });
  add({ type: 'microwave', x: 1686, y: 812, w: 40, h: 34 });
  add({ type: 'fridge', x: 1162, y: 884, w: 92, h: 112 });
  add({ type: 'watercooler', x: 1612, y: 940, w: 46, h: 46 });
  add({ type: 'vending', x: 1150, y: 640, w: 62, h: 100 });
  add({ type: 'roundtable', x: 1420, y: 830, w: 132, h: 132, r: 62 });
  const stoolAt = (x, y, w, h, tx, ty) => {
    const it = add({ type: 'stool', x, y, w, h });
    const cx = x + w / 2;
    const cy = y + h / 2;
    it.seatId = addSeat(cx, cy, Math.atan2(ty - cy, tx - cx), 'stool', 'You perch on the stool.').id;
  };
  stoolAt(1325, 783, 44, 40, 1420, 830);
  stoolAt(1471, 783, 44, 40, 1420, 830);
  stoolAt(1411, 887, 44, 40, 1420, 830);
  add({ type: 'trash', x: 1602, y: 1012, w: 34, h: 34 });

  // ── plants & small props ──────────────────────────────────
  add({ type: 'plant', x: 62, y: 78, w: 66, h: 66, s: 1.1 });
  add({ type: 'plant', x: 1076, y: 78, w: 58, h: 58, s: 0.95 });
  add({ type: 'plant', x: 300, y: 548, w: 54, h: 54, s: 0.85 });
  add({ type: 'plant', x: 858, y: 552, w: 54, h: 54, s: 0.85 });
  add({ type: 'plant', x: 1676, y: 60, w: 52, h: 52, s: 0.9 });
  add({ type: 'plant', x: 1212, y: 414, w: 48, h: 48, s: 0.8 });
  add({ type: 'plant', x: 1700, y: 552, w: 44, h: 44, s: 0.75 });
  add({ type: 'plant', x: 1094, y: 1022, w: 50, h: 50, s: 0.85 });

  // standing table + stools in the open area
  add({ type: 'hightable', x: 470, y: 928, w: 112, h: 70 });
  stoolAt(442, 900, 40, 38, 526, 963);
  stoolAt(570, 900, 40, 38, 526, 963);
  add({ type: 'plant', x: 690, y: 982, w: 46, h: 46, s: 0.8 });
  add({ type: 'plant', x: 340, y: 1030, w: 46, h: 46, s: 0.8 });

  add({ type: 'bin', x: 214, y: 552, w: 30, h: 30 });

  // ── ceiling lights (soft pools) ───────────────────────────
  lights.push({ x: 360, y: 400, r: 300 }, { x: 720, y: 400, r: 300 }, { x: 1000, y: 400, r: 280 });
  lights.push({ x: 400, y: 800, r: 300 }, { x: 760, y: 800, r: 300 });
  lights.push({ x: 1440, y: 250, r: 300 }, { x: 1420, y: 810, r: 330 });
  lights.push({ x: 190, y: 940, r: 260 });

  // ── interactables ─────────────────────────────────────────
  const I = (x, y, w, h, label, action, ico, seatId) =>
    interactables.push({ x, y, w, h, label, action, ico, seatId });

  for (const d of items.filter((i) => i.type === 'desk')) {
    I(d.x + 40, d.y + 6, d.w - 80, d.h - 12, 'Sit at the desk', 'desk', '🖥️', d.seatId);
  }

  // anything with a seat can be sat on directly
  for (const it of items) {
    if (!it.seatId) continue;
    if (it.type === 'chair') I(it.x, it.y, it.w, it.h, 'Sit down', 'sit', '🪑', it.seatId);
    else if (it.type === 'confchair') I(it.x, it.y, it.w, it.h, 'Take a seat', 'sit', '🪑', it.seatId);
    else if (it.type === 'stool') I(it.x, it.y, it.w, it.h, 'Sit on the stool', 'sit', '🪑', it.seatId);
    else if (it.type === 'sofa') I(it.x, it.y, it.w, it.h, 'Sit on the sofa', 'sit', '🛋️', it.seatId);
    else if (it.type === 'armchair') I(it.x, it.y, it.w, it.h, 'Sit down', 'sit', '🪑', it.seatId);
  }

  const find = (t) => items.find((i) => i.type === t);
  const cm = find('coffeemachine');
  I(cm.x, cm.y, cm.w, cm.h, 'Make a coffee', 'coffee', '☕');
  const wc = find('watercooler');
  I(wc.x, wc.y, wc.w, wc.h, 'Drink some water', 'water', '💧');
  const fr = find('fridge');
  I(fr.x, fr.y, fr.w, fr.h, 'Open the fridge', 'fridge', '🧊');
  const vd = find('vending');
  I(vd.x, vd.y, vd.w, vd.h, 'Buy a snack', 'snack', '🍫');
  const wb = find('whiteboard');
  I(wb.x, wb.y, wb.w, wb.h, 'Read the whiteboard', 'board', '📝');
  const pr = find('printer');
  I(pr.x, pr.y, pr.w, pr.h, 'Print something', 'printer', '🖨️');
  const st = find('sink');
  I(st.x, st.y, st.w, st.h, 'Wash your mug', 'sink', '🫧');
  const mw = find('microwave');
  I(mw.x, mw.y, mw.w, mw.h, 'Heat up lunch', 'microwave', '🍱');
  const mt = find('meetingtable');
  I(mt.x + 20, mt.y + 20, mt.w - 40, mt.h - 40, 'Read the agenda', 'meetingnotes', '📝');
  const ct = find('coffeetable');
  I(ct.x, ct.y, ct.w, ct.h, 'Read the magazine', 'magazine', '📖');
  const sh = find('shelf');
  I(sh.x, sh.y, sh.w, sh.h, 'Browse the books', 'books', '📚');
  I(780, H - T - 4, 130, 40, 'Open the front door', 'door', '🚪');

  const spawn = { x: 845, y: 985 };

  return { items, solids, interactables, glass, lights, door, spawn, seats };
}
