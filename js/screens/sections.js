// Overview of all sections (CEFR levels) with progress and jump-ahead tests.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, progressBar, levelChip } from '../ui/components.js';
import { getPath, currentSectionIdx, sectionProgress, wordsLearnedIn } from '../core/path.js';
import { startJump } from '../ui/launch.js';
import { fmt } from '../core/util.js';

export const title = 'Abschnitte';

export function render() {
  const path = getPath();
  const cur = currentSectionIdx();
  return h(
    'div',
    { class: 'page page-sections' },
    h('header', { class: 'page-head' }, h('h1', null, 'Abschnitte'), h('p', { class: 'page-sub' }, 'Jeder Abschnitt entspricht einem Sprachniveau. Du kannst jederzeit zurückgehen oder per Test nach vorne springen.')),
    h(
      'div',
      { class: 'section-list' },
      path.sections.map((sec) => {
        const sp = sectionProgress(sec);
        const locked = sec.idx > cur;
        const learned = wordsLearnedIn(sec.words);
        return h(
          'article',
          { class: `card section-card sec-${sec.color} ${locked ? 'is-locked' : ''}` },
          h('div', { class: 'section-card-top' },
            levelChip(sec.level),
            h('span', { class: 'muted small' }, `Abschnitt ${sec.idx + 1} · ${sec.units.length} Einheiten · ${fmt(sec.words.length)} Wörter`),
          ),
          h('h2', null, sec.title),
          h('p', { class: 'muted' }, sec.desc),
          h('div', { class: 'section-card-progress' }, progressBar(sp.pct, { color: sec.color, label: `Fortschritt ${sec.level}` }), h('span', null, `${Math.round(sp.pct * 100)} %`)),
          h('p', { class: 'small muted' }, `${fmt(learned)} von ${fmt(sec.words.length)} Wörtern gelernt`),
          h('div', { class: 'section-card-actions' },
            locked
              ? [
                  button('Hierher springen', { variant: 'primary', icon: 'bolt', onClick: () => startJump(sec.idx) }),
                  h('a', { class: 'btn btn-ghost', href: `#/path/${sec.idx}` }, icon('eye', { size: 20 }), h('span', null, 'Ansehen')),
                ]
              : h('a', { class: 'btn btn-primary', href: `#/path/${sec.idx}` }, icon(sp.pct >= 1 ? 'check' : 'path', { size: 20 }), h('span', null, sp.pct >= 1 ? 'Ansehen' : sec.idx === cur ? 'Fortsetzen' : 'Öffnen')),
          ),
        );
      }),
    ),
  );
}
