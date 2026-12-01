import { store } from '../core/store.js';

const mq = window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme() {
  const s = store.state.settings;
  const root = document.documentElement;
  // Only remove a theme attribute Lexio set itself; a host page may stamp its own.
  if (s.theme === 'light' || s.theme === 'dark') {
    root.dataset.theme = s.theme;
    root.dataset.lexioTheme = '1';
  } else if (root.dataset.lexioTheme) {
    delete root.dataset.theme;
    delete root.dataset.lexioTheme;
  }
  root.classList.toggle('reduce-motion', !!s.reduceMotion);
  const dark = s.theme === 'dark' || (s.theme === 'system' && mq.matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = dark ? '#000000' : '#f2f2f7';
  document.head.append(meta);
  try {
    localStorage.setItem('lexio.theme', s.theme);
  } catch {
    /* storage unavailable */
  }
}

mq.addEventListener?.('change', () => applyTheme());
