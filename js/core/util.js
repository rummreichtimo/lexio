// Small, dependency-free helpers shared across the app.

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD (streaks follow the user's local midnight). */
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function keyToUTC(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from key a to key b (DST-safe). */
export function dayDiff(a, b) {
  return Math.round((keyToUTC(b) - keyToUTC(a)) / DAY);
}

export function addDays(key, n) {
  const t = new Date(keyToUTC(key) + n * DAY);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export function weekdayShort(key) {
  return WEEKDAYS[new Date(keyToUTC(key)).getUTCDay()];
}

export function formatDate(key, opts = { day: 'numeric', month: 'long' }) {
  return new Date(keyToUTC(key)).toLocaleDateString('de-DE', { ...opts, timeZone: 'UTC' });
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rnd() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffle(list, rnd = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const sample = (list, n, rnd) => shuffle(list, rnd).slice(0, n);
export const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Weighted choice from [value, weight] pairs; returns null when all weights are 0. */
export function weighted(pairs, rnd = Math.random) {
  const valid = pairs.filter(([, w]) => w > 0);
  const total = valid.reduce((s, [, w]) => s + w, 0);
  if (!total) return null;
  let r = rnd() * total;
  for (const [v, w] of valid) {
    r -= w;
    if (r <= 0) return v;
  }
  return valid[valid.length - 1][0];
}

export function chunkBalanced(list, size) {
  if (!list.length) return [];
  const n = Math.max(1, Math.round(list.length / size));
  const out = [];
  let start = 0;
  for (let i = 0; i < n; i++) {
    const len = Math.floor(list.length / n) + (i < list.length % n ? 1 : 0);
    out.push(list.slice(start, start + len));
    start += len;
  }
  return out;
}

export function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export const fmt = (n) => Number(n).toLocaleString('de-DE');
export const pct = (v) => `${Math.round(v * 100)} %`;

export function plural(n, one, many) {
  return `${fmt(n)} ${n === 1 ? one : many}`;
}

export function formatDuration(sec) {
  sec = Math.round(sec);
  if (sec < 60) return `${sec} Sek.`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} Std. ${rest} Min.` : `${h} Std.`;
}

export function formatClock(sec) {
  sec = Math.round(sec);
  return `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
}

/** Human “in 3 Tagen” style for a future timestamp. */
export function formatDue(ts, now = Date.now()) {
  const d = ts - now;
  if (d <= 0) return 'jetzt fällig';
  if (d < HOUR) return `in ${Math.max(1, Math.round(d / MIN))} Min.`;
  if (d < DAY) return `in ${Math.round(d / HOUR)} Std.`;
  const days = Math.round(d / DAY);
  if (days < 45) return days === 1 ? 'morgen' : `in ${days} Tagen`;
  const months = Math.round(days / 30);
  return months === 1 ? 'in 1 Monat' : `in ${months} Monaten`;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export const reducedMotion = () =>
  document.documentElement.classList.contains('reduce-motion') ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
