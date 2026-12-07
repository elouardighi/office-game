export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

/** Shortest signed difference between two angles. */
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Smoothly rotate `a` towards `b`. */
export function dampAngle(a, b, l, dt) {
  return a + angleDiff(a, b) * (1 - Math.exp(-l * dt));
}

/** Deterministic pseudo random generator. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rounded rectangle path. */
export function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

export function ell(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
}

/** Draw with a soft drop shadow. */
export function shadowed(ctx, opts, draw) {
  ctx.save();
  ctx.shadowColor = opts.color || 'rgba(30, 24, 16, 0.44)';
  ctx.shadowBlur = opts.blur ?? 14;
  ctx.shadowOffsetX = opts.ox ?? 2;
  ctx.shadowOffsetY = opts.oy ?? 7;
  draw();
  ctx.restore();
}

/** Vertical-ish linear gradient helper. */
export function vgrad(ctx, x, y0, y1, stops) {
  const g = ctx.createLinearGradient(x, y0, x, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function hgrad(ctx, x0, x1, y, stops) {
  const g = ctx.createLinearGradient(x0, y, x1, y);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

/** A tiny noise canvas used to texture floors. */
export function makeNoise(size, seed, strength) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  const img = c.createImageData(size, size);
  const rand = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (rand() - 0.5) * 255 * strength;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function rectDist(px, py, r) {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.hypot(dx, dy);
}
