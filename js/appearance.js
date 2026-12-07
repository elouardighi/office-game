// ─────────────────────────────────────────────────────────────
//  Character appearance: palettes, option lists, defaults, storage
// ─────────────────────────────────────────────────────────────

export const SKINS = [
  { c: '#f7d8bd', s: '#e4b998', n: '#efc8a8' },
  { c: '#f0c5a2', s: '#dba57b', n: '#e6b58d' },
  { c: '#e3ad84', s: '#c88d63', n: '#d89c72' },
  { c: '#c98f65', s: '#a9724c', n: '#bb7f56' },
  { c: '#a06b46', s: '#7f5133', n: '#8f5c3b' },
  { c: '#6f4831', s: '#553424', n: '#5f3b28' },
];

export const HAIR_COLORS = [
  { c: '#241b17', h: '#4a362c' },
  { c: '#3d2a20', h: '#5e4232' },
  { c: '#5b3d29', h: '#7c5738' },
  { c: '#7f5634', h: '#a07447' },
  { c: '#a87b4a', h: '#c39a63' },
  { c: '#d3aa6f', h: '#e6c690' },
  { c: '#9a9aa2', h: '#b6b6be' },
  { c: '#b34a30', h: '#cf6b4c' },
];

export const SHIRTS = [
  '#7fa6cb', '#c98a63', '#6faa7f', '#b07fc0',
  '#d3b25e', '#c97f8f', '#6fa3a8', '#8a93a8',
  '#eceae4', '#2f353d', '#3f6d8a', '#b34a3f',
];

export const PANTS = [
  '#39414f', '#262b33', '#5a6472', '#6b5a44', '#3f4a5c', '#8a8276',
];

export const BUILDS = [
  { id: 'slim', label: 'Slim', w: 0.88, d: 0.92 },
  { id: 'regular', label: 'Regular', w: 1, d: 1 },
  { id: 'broad', label: 'Broad', w: 1.16, d: 1.08 },
];

export const SHIRT_STYLES = [
  { id: 'tee', label: 'T-shirt' },
  { id: 'button', label: 'Button-up' },
  { id: 'hoodie', label: 'Hoodie' },
];

export const HAIR_STYLES = [
  { id: 'short', label: 'Short' },
  { id: 'fade', label: 'Fade' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'curly', label: 'Curly' },
  { id: 'long', label: 'Long' },
  { id: 'bun', label: 'Bun' },
  { id: 'bald', label: 'Bald' },
];

export const ACCS = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'cap', label: 'Cap' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'lanyard', label: 'Lanyard' },
];

const COUNTS = {
  skin: SKINS.length,
  hair: HAIR_STYLES.length,
  hairColor: HAIR_COLORS.length,
  shirt: SHIRTS.length,
  shirtStyle: SHIRT_STYLES.length,
  pants: PANTS.length,
  build: BUILDS.length,
  acc: ACCS.length,
};

export function defaultAppearance() {
  return {
    skin: 1,
    hair: 0,
    hairColor: 1,
    shirt: 0,
    shirtStyle: 0,
    pants: 0,
    build: 1,
    acc: 0,
  };
}

/** Coerce anything into a valid appearance object. */
export function sanitizeApp(a) {
  const out = defaultAppearance();
  if (!a || typeof a !== 'object') return out;
  for (const [key, max] of Object.entries(COUNTS)) {
    const v = a[key];
    if (Number.isInteger(v) && v >= 0 && v < max) out[key] = v;
  }
  return out;
}

const KEY = 'northwind:appearance';

export function loadAppearance() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultAppearance();
    return sanitizeApp(JSON.parse(raw));
  } catch {
    return defaultAppearance();
  }
}

export function saveAppearance(a) {
  try { localStorage.setItem(KEY, JSON.stringify(sanitizeApp(a))); } catch { /* ignore */ }
}

export function shirtOf(app) {
  return SHIRTS[sanitizeApp(app).shirt];
}
