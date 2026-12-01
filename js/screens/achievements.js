// Achievements with real progress.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { progressBar } from '../ui/components.js';
import { store } from '../core/store.js';
import { ACHIEVEMENTS } from '../core/gamify.js';
import { fmt } from '../core/util.js';

export const title = 'Erfolge';

export function render() {
  const got = store.state.achievements;
  const unlocked = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  const list = ACHIEVEMENTS.map((a) => ({ a, v: Math.min(a.goal, a.value()), on: !!got[a.id] })).sort((x, y) => Number(y.on) - Number(x.on) || y.v / y.a.goal - x.v / x.a.goal);
  return h(
    'div',
    { class: 'page page-achievements' },
    h('header', { class: 'page-head' }, h('h1', null, 'Erfolge'), h('p', { class: 'page-sub' }, `${unlocked} von ${ACHIEVEMENTS.length} freigeschaltet`)),
    progressBar(unlocked / ACHIEVEMENTS.length, { color: 'yellow', label: 'Freigeschaltete Erfolge' }),
    h(
      'ul',
      { class: 'ach-grid' },
      list.map(({ a, v, on }) =>
        h(
          'li',
          { class: `ach ${on ? 'is-on' : 'is-off'}` },
          h('div', { class: `ach-badge tone-${a.color}` }, icon(on ? a.icon : a.icon, { size: 30, fill: true })),
          h('div', { class: 'ach-body' },
            h('h3', null, a.title),
            h('p', null, a.desc),
            on
              ? h('p', { class: 'ach-date' }, `Freigeschaltet am ${new Date(got[a.id]).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`)
              : h('div', { class: 'ach-progress' }, progressBar(v / a.goal, { color: a.color, label: `${a.title} Fortschritt` }), h('span', null, `${fmt(v)} / ${fmt(a.goal)}`)),
          ),
        ),
      ),
    ),
  );
}
