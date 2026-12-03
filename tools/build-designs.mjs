// Builds css/tokens.css from js/ui/designs.js.
// Every design gets the full token set the stylesheets use; derived text colours
// are nudged until they meet WCAG AA (4.5:1) against the surfaces they sit on.
//   node tools/build-designs.mjs
import { writeFile } from 'node:fs/promises';
import { DESIGNS, DEFAULT_DESIGN } from '../js/ui/designs.js';

const FAMILIES = ['green', 'blue', 'indigo', 'orange', 'red', 'yellow', 'teal', 'muted'];
const warnings = [];

// ---------- colour maths ----------
const hex2rgb = (hex) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const rgb2hex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const lum = (hex) => {
  const [r, g, b] = hex2rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** Mix b into a by t (0 → a, 1 → b). */
const mix = (a, b, t) => {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return rgb2hex(A.map((v, i) => v + (B[i] - v) * t));
};
const rgba = (hex, alpha) => `rgba(${hex2rgb(hex).join(', ')}, ${alpha})`;

function rgb2hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}
function hsl2rgb([h, s, l]) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}
/** Move lightness in `dir` (−1 darker, +1 lighter) until `ok(colour)` holds. */
function shift(hex, dir, ok) {
  const [h, s, l0] = rgb2hsl(hex2rgb(hex));
  for (let i = 0; i <= 100; i++) {
    const l = Math.max(0, Math.min(1, l0 + dir * i * 0.01));
    const c = rgb2hex(hsl2rgb([h, s, l]));
    if (ok(c)) return c;
    if (l === 0 || l === 1) break;
  }
  return dir < 0 ? '#000000' : '#FFFFFF';
}
/** Composite a translucent colour over an opaque one. */
const over = (hex, alpha, base) => mix(base, hex, alpha);

// ---------- token derivation ----------
function tokens(d, c, scheme) {
  const dark = scheme === 'dark';
  const out = {};
  const S = c.surface;
  const B = c.bg;
  const S2 = c.surface2;
  const T = c.text;
  const darkInk = dark ? B : T; // dark text used on light fills
  const AA = 4.5;
  const towardText = dark ? 1 : -1;
  const readableOn = (bgs, min = AA) => (col) => bgs.every((b) => contrast(col, b) >= min);

  out['color-scheme'] = scheme;
  out['--bg'] = B;
  out['--surface'] = S;
  out['--surface-2'] = S2;
  out['--text'] = T;
  out['--text-2'] = shift(c.text2 || mix(T, S, 0.35), towardText, readableOn([S, B, S2], 4.6));
  out['--text-3'] = shift(mix(out['--text-2'], S, 0.18), towardText, readableOn([S, B], AA));
  out['--fill'] = rgba(T, dark ? 0.12 : 0.07);
  out['--fill-2'] = rgba(T, dark ? 0.2 : 0.12);
  out['--line'] = mix(S, T, dark ? 0.16 : 0.12);
  out['--line-strong'] = mix(S, T, dark ? 0.26 : 0.22);
  out['--sep'] = rgba(T, dark ? 0.16 : 0.12);
  out['--locked'] = mix(S, T, dark ? 0.14 : 0.1);
  out['--locked-deep'] = mix(S, T, dark ? 0.06 : 0.22);
  out['--locked-ink'] = shift(mix(S, T, 0.42), towardText, readableOn([out['--locked']], 3));

  const onFor = (bg, min = AA) => {
    const light = '#FFFFFF';
    const prefs = d.onPref === 'dark' ? [darkInk, light] : [light, darkInk];
    return prefs.find((p) => contrast(p, bg) >= min) || null;
  };

  const family = (name, base) => {
    const tint = rgba(base, dark ? 0.2 : 0.13);
    const solid = mix(S, base, dark ? 0.2 : 0.14);
    const tintOverS = over(base, dark ? 0.2 : 0.13, S);
    const ink = shift(base, towardText, readableOn([S, B, S2, solid, tintOverS], AA));
    // Band: a background that carries body text. Prefer the base hue itself.
    let band = base;
    let on = onFor(base);
    if (!on) {
      const wantLight = d.onPref !== 'dark';
      band = shift(base, wantLight ? -1 : 1, (x) => contrast(wantLight ? '#FFFFFF' : darkInk, x) >= AA);
      on = wantLight ? '#FFFFFF' : darkInk;
      if (contrast(on, band) < AA) {
        band = shift(base, -1, (x) => contrast('#FFFFFF', x) >= AA);
        on = '#FFFFFF';
      }
    }
    const fg = onFor(base, 3) || (contrast('#FFFFFF', base) > contrast(darkInk, base) ? '#FFFFFF' : darkInk);
    out[`--${name}`] = base;
    out[`--${name}-deep`] = mix(base, '#000000', dark ? 0.4 : 0.24);
    out[`--${name}-ink`] = ink;
    out[`--${name}-tint`] = tint;
    out[`--${name}-band`] = band;
    out[`--${name}-solid`] = solid;
    out[`--${name}-on`] = on;
    out[`--${name}-fg`] = fg;
  };
  FAMILIES.forEach((f) => family(f, c[f]));
  out['--pink'] = c.pink;

  family('accent', c.accent);
  out['--on-accent'] = onFor(c.accent) || (() => { warnings.push(`${d.id}/${scheme}: no readable text on accent ${c.accent}`); return '#FFFFFF'; })();
  out['--accent-fg'] = out['--on-accent'];
  out['--success-btn'] = out['--green-band'];
  out['--success-btn-deep'] = mix(out['--green-band'], '#000000', 0.28);
  out['--on-success'] = out['--green-on'];

  out['--material'] = rgba(B, 0.94); // near-opaque: stats must stay readable over animated backdrops
  out['--material-line'] = rgba(T, dark ? 0.1 : 0.08);
  out['--scrim'] = dark ? 'rgba(0, 0, 0, 0.6)' : rgba(mix(T, '#000000', 0.5), 0.34);
  out['--shadow-1'] = dark ? 'none' : `0 1px 2px ${rgba(T, 0.05)}, 0 2px 8px ${rgba(T, 0.04)}`;
  out['--shadow-2'] = dark ? '0 18px 50px rgba(0, 0, 0, 0.6)' : `0 18px 50px ${rgba(T, 0.16)}, 0 4px 12px ${rgba(T, 0.06)}`;
  out['--seg-on'] = dark ? mix(S, T, 0.18) : S;
  out['--player-bg'] = dark ? mix(B, S, 0.5) : S;
  out['--option-bg'] = dark ? 'transparent' : S;
  out['--explain-bg'] = dark ? 'rgba(0, 0, 0, 0.3)' : S;

  // Sequential ramp from the accent hue for heatmap and stage bars.
  const deepest = shift(c.accent, dark ? 1 : -1, (x) => contrast(x, S) >= 7);
  const ramp = [0.25, 0.5, 0.75, 1].map((t) => mix(S, deepest, t));
  out['--hm-0'] = 'var(--fill)';
  ramp.forEach((col, i) => { out[`--hm-${i + 1}`] = col; });
  ramp.forEach((col, i) => {
    out[`--sb-${i + 1}`] = col;
    out[`--sb-ink-${i + 1}`] = contrast('#FFFFFF', col) >= contrast(T, col) && contrast('#FFFFFF', col) >= AA ? '#FFFFFF' : (contrast(darkInk, col) >= contrast(T, col) ? darkInk : T);
  });

  out['--font'] = d.font;
  out['--font-round'] = d.ui;
  out['--font-display'] = d.display;
  out['--font-word'] = d.word;
  out['--logo-a'] = c.accent;
  out['--logo-b'] = mix(c.accent, '#000000', 0.25);
  out['--logo-mark'] = out['--on-accent'];
  out['--logo-check'] = c.green === c.accent ? c.accent : c.green;

  // Self-check: everything that renders text.
  const checks = [
    ['text/surface', T, S], ['text/bg', T, B], ['text-2/surface', out['--text-2'], S], ['text-3/surface', out['--text-3'], S],
    ['on-accent/accent', out['--on-accent'], c.accent], ['accent-ink/surface', out['--accent-ink'], S],
  ];
  FAMILIES.forEach((f) => {
    checks.push([`${f}-on/band`, out[`--${f}-on`], out[`--${f}-band`]]);
    checks.push([`${f}-ink/solid`, out[`--${f}-ink`], out[`--${f}-solid`]]);
  });
  checks.forEach(([label, a, b]) => {
    const r = contrast(a, b);
    if (r < AA) warnings.push(`${d.id}/${scheme}: ${label} ${a} on ${b} = ${r.toFixed(2)}`);
  });
  return out;
}

const block = (selector, t) => `${selector} {\n${Object.entries(t).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n`;

let css = `/* Generated by tools/build-designs.mjs from js/ui/designs.js. Do not edit by hand. */\n\n`;
for (const d of DESIGNS) {
  const own = `:root[data-design="${d.id}"], .dp-scope[data-design="${d.id}"]`;
  const sel = d.id === DEFAULT_DESIGN ? `:root, ${own}` : own;
  css += `/* ${d.name} */\n${block(sel, tokens(d, d.colors, d.scheme))}\n`;
  if (d.night) css += `/* ${d.name} · Nacht */\n${block(`:root[data-design="${d.id}"][data-scheme="dark"]`, tokens(d, d.nightColors, 'dark'))}\n`;
}

await writeFile(new URL('../css/tokens.css', import.meta.url), css);
console.log(`css/tokens.css: ${DESIGNS.length} designs`);
if (warnings.length) {
  console.log(`\n${warnings.length} contrast warnings:`);
  warnings.forEach((w) => console.log('  ' + w));
  process.exitCode = 1;
} else console.log('All text pairings meet WCAG AA.');
