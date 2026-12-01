// Hash router: #/route/param — works on any static host.
import * as home from './screens/home.js';
import * as path from './screens/path.js';
import * as sections from './screens/sections.js';
import * as review from './screens/review.js';
import * as library from './screens/library.js';
import * as stats from './screens/stats.js';
import * as achievements from './screens/achievements.js';
import * as settings from './screens/settings.js';
import * as profile from './screens/profile.js';
import { setActiveNav, refreshChrome } from './ui/shell.js';

const ROUTES = { home, path, sections, review, library, stats, achievements, settings, profile };

export const router = {
  start() {
    window.addEventListener('hashchange', () => this.render());
    this.render();
  },

  parse() {
    const [name = 'home', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
    return { name: ROUTES[name] ? name : 'home', param: decodeURIComponent(rest.join('/')) };
  },

  go(target) {
    const hash = `#/${target}`;
    if (location.hash === hash) this.render();
    else location.hash = hash;
  },

  render({ keepScroll = false } = {}) {
    const { name, param } = this.parse();
    const view = document.getElementById('view');
    if (!view) return;
    const y = window.scrollY;
    const screen = ROUTES[name];
    const el = screen.render(param);
    view.replaceChildren(el);
    view.dataset.route = name;
    setActiveNav(name);
    document.title = screen.title ? `${typeof screen.title === 'function' ? screen.title(param) : screen.title} · Lexio` : 'Lexio';
    refreshChrome();
    if (keepScroll) window.scrollTo(0, y);
    else {
      window.scrollTo(0, 0);
      screen.afterRender?.(el, param);
    }
  },

  refresh() {
    this.render({ keepScroll: true });
  },
};
