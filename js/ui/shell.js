// App chrome: sidebar (desktop), top stats bar + tab bar (phone), right rail (wide screens).
import { h } from './dom.js';
import { icon } from './icons.js';
import { ring, progressBar } from './components.js';
import { streakNow, todayXp, dailyGoal, levelInfo, ensureQuests, questText, questIcon, practicedToday } from '../core/gamify.js';
import { dueList } from '../core/session.js';
import { store } from '../core/store.js';
import { fmt } from '../core/util.js';

export const NAV = [
  { route: 'home', label: 'Start', icon: 'home' },
  { route: 'path', label: 'Lernpfad', icon: 'path' },
  { route: 'review', label: 'Üben', icon: 'repeat', badge: true },
  { route: 'library', label: 'Wörter', icon: 'book' },
  { route: 'stats', label: 'Statistik', icon: 'chart', desktop: true },
  { route: 'achievements', label: 'Erfolge', icon: 'trophy', desktop: true },
  { route: 'settings', label: 'Einstellungen', icon: 'sliders', desktop: true },
  { route: 'profile', label: 'Profil', icon: 'user', mobile: true },
];

let logoCount = 0;
export function logo(size = 34) {
  const id = `lg${logoCount++}`;
  return h('span', {
    class: 'logo',
    'aria-hidden': 'true',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 64 64"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--logo-a)"/><stop offset="1" style="stop-color:var(--logo-b)"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#${id})"/><path d="M19 15.5h26a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8H32.5l-9.5 7.5v-7.5h-4a8 8 0 0 1-8-8v-12a8 8 0 0 1 8-8Z" style="fill:var(--logo-mark)"/><path d="m23.5 29.5 6 6 11.5-11.5" fill="none" style="stroke:var(--logo-check)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  });
}

const refs = {};

export function mountShell(root) {
  const navLink = (n, cls) =>
    h('a', { href: `#/${n.route}`, class: cls, dataset: { route: n.route } },
      h('span', { class: `${cls}-icon` }, icon(n.icon, { size: cls === 'tab' ? 25 : 22 }), n.badge ? h('span', { class: 'badge', hidden: true, dataset: { badge: n.route } }) : null),
      h('span', { class: `${cls}-label` }, n.label),
    );

  const sidebar = h(
    'nav',
    { class: 'sidebar', 'aria-label': 'Hauptnavigation' },
    h('a', { class: 'brand', href: '#/home' }, logo(36), h('span', { class: 'brand-name' }, 'Lexio')),
    h('div', { class: 'side-links' }, NAV.filter((n) => !n.mobile).map((n) => navLink(n, 'side-link'))),
  );

  refs.topStats = h('div', { class: 'topbar-stats' });
  const topbar = h('header', { class: 'topbar' }, h('a', { class: 'brand is-compact', href: '#/home', 'aria-label': 'Lexio – Start' }, logo(30)), refs.topStats);

  const tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Navigation' }, NAV.filter((n) => !n.desktop).map((n) => navLink(n, 'tab')));

  refs.rail = h('aside', { class: 'rail', 'aria-label': 'Tagesübersicht' });
  const view = h('main', { id: 'view', class: 'view', tabindex: '-1' });

  root.replaceChildren(h('div', { class: 'shell' }, sidebar, h('div', { class: 'shell-center' }, topbar, view), refs.rail, tabbar));
}

export function setActiveNav(route) {
  const map = { sections: 'path', unit: 'path' };
  const r = map[route] || route;
  const mobileProfile = ['stats', 'achievements', 'settings'].includes(r) ? 'profile' : r;
  document.querySelectorAll('[data-route]').forEach((a) => {
    const isTab = a.classList.contains('tab');
    const on = isTab ? a.dataset.route === mobileProfile : a.dataset.route === r;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function statPill(ic, value, label, tone, href) {
  return h('a', { class: `stat-pill tone-${tone}`, href, 'aria-label': label, title: label }, icon(ic, { size: 20, fill: true }), h('span', null, value));
}

export function refreshChrome() {
  if (!refs.topStats) return;
  const streak = streakNow();
  const xp = todayXp();
  const goal = dailyGoal();
  const lv = levelInfo();
  const due = dueList().length;

  refs.topStats.replaceChildren(
    statPill('flame', fmt(streak), `Lernserie: ${streak} Tage`, practicedToday() ? 'orange' : 'muted', '#/stats'),
    h('a', { class: 'stat-pill tone-yellow', href: '#/home', 'aria-label': `Tagesziel: ${xp} von ${goal} XP`, title: 'Tagesziel' },
      ring(xp / goal, { size: 22, stroke: 3.5, color: 'yellow' }), h('span', null, `${Math.min(xp, 9999)}/${goal}`)),
    statPill('medal', lv.level, `Level ${lv.level}`, 'indigo', '#/profile'),
  );

  document.querySelectorAll('[data-badge="review"]').forEach((b) => {
    b.hidden = !due;
    b.textContent = due > 99 ? '99+' : String(due);
  });

  // Right rail (wide screens)
  const quests = ensureQuests();
  refs.rail.replaceChildren(
    h('div', { class: 'rail-stats' },
      statPill('flame', fmt(streak), `Lernserie: ${streak} Tage`, practicedToday() ? 'orange' : 'muted', '#/stats'),
      statPill('bolt', fmt(store.state.xp), `${store.state.xp} XP gesamt`, 'yellow', '#/stats'),
      statPill('medal', lv.level, `Level ${lv.level}`, 'indigo', '#/profile'),
    ),
    h('section', { class: 'card rail-card' },
      h('div', { class: 'rail-goal' },
        ring(xp / goal, { size: 64, stroke: 7, color: 'yellow', content: icon('bolt', { size: 24, fill: true }), label: 'Tagesziel' }),
        h('div', null, h('h3', null, 'Tagesziel'), h('p', null, xp >= goal ? `Geschafft! ${xp} XP heute` : `${xp} von ${goal} XP`)),
      ),
    ),
    h('section', { class: 'card rail-card' },
      h('h3', null, 'Tagesaufgaben'),
      h('ul', { class: 'quest-list is-compact' }, quests.map(questItem)),
    ),
    h('section', { class: 'card rail-card' },
      h('h3', null, `Level ${lv.level}`),
      progressBar(lv.pct, { color: 'indigo', label: 'Level-Fortschritt' }),
      h('p', { class: 'muted small' }, `Noch ${fmt(lv.need - lv.into)} XP bis Level ${lv.level + 1}`),
    ),
  );
}

export function questItem(q) {
  return h(
    'li',
    { class: `quest ${q.done ? 'is-done' : ''}` },
    h('span', { class: 'quest-icon' }, icon(q.done ? 'check' : questIcon(q), { size: 18, fill: true })),
    h('div', { class: 'quest-body' },
      h('span', { class: 'quest-text' }, questText(q)),
      progressBar(q.progress / q.target, { color: q.done ? 'green' : 'yellow', label: questText(q) }),
    ),
    h('span', { class: 'quest-count' }, `${q.progress}/${q.target}`),
  );
}
