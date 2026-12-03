// Applies the chosen design: data-design/data-scheme on <html>, its web fonts,
// the browser theme colour and the ambient background animation.
import { store } from '../core/store.js';
import { reducedMotion } from '../core/util.js';
import { designById, fontHref } from './designs.js';
import { startFx } from './fx.js';

const mq = window.matchMedia('(prefers-color-scheme: dark)');

export const currentDesign = () => designById(store.state.settings.design);

/** Light or dark for a design. Only designs with a night variant follow the device/Tag-Nacht switch. */
export function schemeFor(d, mode = store.state.settings.theme) {
  if (!d.night) return d.scheme;
  return mode === 'dark' || (mode === 'system' && mq.matches) ? 'dark' : 'light';
}

function loadFonts(d) {
  const href = fontHref(d);
  let link = document.getElementById('design-fonts');
  if (!link) {
    link = document.createElement('link');
    link.id = 'design-fonts';
    link.rel = 'stylesheet';
    document.head.append(link);
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  return href;
}

export function applyTheme({ animate = false } = {}) {
  const s = store.state.settings;
  const d = designById(s.design);
  const scheme = schemeFor(d);
  const root = document.documentElement;
  const changed = root.dataset.design !== d.id || root.dataset.scheme !== scheme;

  const swap = () => {
    root.dataset.design = d.id;
    root.dataset.scheme = scheme;
  };
  // Cross-fade between designs where the browser supports view transitions.
  if (animate && changed && document.startViewTransition && !reducedMotion()) document.startViewTransition(swap);
  else swap();

  root.classList.toggle('reduce-motion', !!s.reduceMotion);
  const href = loadFonts(d);

  const bg = getComputedStyle(root).getPropertyValue('--bg').trim() || '#ffffff';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = bg;
  document.head.append(meta);
  root.style.colorScheme = scheme;

  // Remembered for the inline script in index.html, which applies it before first paint.
  try {
    localStorage.setItem('lexio.design', d.id);
    localStorage.setItem('lexio.scheme', scheme);
    localStorage.setItem('lexio.theme', s.theme);
    localStorage.setItem('lexio.night', d.night ? '1' : '0');
    localStorage.setItem('lexio.fonts', href);
  } catch {
    /* storage unavailable */
  }

  startFx(d, scheme);
}

mq.addEventListener?.('change', () => applyTheme());
