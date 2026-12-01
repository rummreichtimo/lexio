// Profile hub (phone tab): identity, key numbers, links to stats, achievements, settings.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { progressBar } from '../ui/components.js';
import { store } from '../core/store.js';
import { levelInfo, streakNow, ACHIEVEMENTS } from '../core/gamify.js';
import { learnedCount } from '../core/learning.js';
import { fmt, pct } from '../core/util.js';

export const title = 'Profil';

function link(href, ic, tone, label, value) {
  return h('a', { class: 'set-row is-link', href }, h('span', { class: `set-icon tone-${tone}` }, icon(ic, { size: 18 })), h('div', { class: 'set-label' }, h('span', null, label)), value ? h('span', { class: 'muted' }, value) : null, icon('chevronRight', { size: 18, cls: 'set-chevron' }));
}

export function render() {
  const s = store.state;
  const lv = levelInfo();
  const name = s.profile.name || 'Dein Profil';
  const since = new Date(s.createdAt).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const unlocked = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).length;
  const acc = s.counters.answers ? s.counters.correct / s.counters.answers : null;

  return h(
    'div',
    { class: 'page page-profile' },
    h(
      'header',
      { class: 'profile-head' },
      h('div', { class: 'avatar', 'aria-hidden': 'true' }, s.profile.name ? s.profile.name[0].toUpperCase() : icon('user', { size: 34 })),
      h('h1', null, name),
      h('p', { class: 'muted' }, `Dabei seit ${since}${s.profile.placement ? ` · Start bei ${s.profile.placement.level}` : ''}`),
    ),
    h('div', { class: 'kpis is-cards' },
      h('div', { class: 'kpi' }, h('strong', null, fmt(streakNow())), h('span', null, 'Tage Serie')),
      h('div', { class: 'kpi' }, h('strong', null, fmt(s.xp)), h('span', null, 'XP gesamt')),
      h('div', { class: 'kpi' }, h('strong', null, fmt(learnedCount())), h('span', null, 'Wörter')),
      h('div', { class: 'kpi' }, h('strong', null, acc == null ? '–' : pct(acc)), h('span', null, 'richtig')),
    ),
    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', null, `Level ${lv.level}`), h('span', { class: 'muted small' }, `${fmt(lv.into)} / ${fmt(lv.need)} XP`)),
      progressBar(lv.pct, { color: 'indigo', label: 'Level-Fortschritt' }),
    ),
    h('section', { class: 'group' },
      h('div', { class: 'group-body' },
        link('#/stats', 'chart', 'blue', 'Statistik'),
        link('#/achievements', 'trophy', 'yellow', 'Erfolge', `${unlocked}/${ACHIEVEMENTS.length}`),
        link('#/sections', 'layers', 'indigo', 'Abschnitte'),
        link('#/settings', 'sliders', 'muted', 'Einstellungen'),
      ),
    ),
  );
}
