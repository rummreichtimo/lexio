// Matching pairs: English ↔ German, or definitions ↔ words.
import { h } from '../ui/dom.js';
import { getWord } from '../core/vocab.js';
import { speak } from '../core/speech.js';
import { instruction } from './common.js';
import { shuffle } from '../core/util.js';
import { store } from '../core/store.js';
import { playSound, haptic } from '../core/feedback.js';

export function mountMatch(root, item, api) {
  const words = item.ids.map(getWord).filter(Boolean);
  const isDef = item.type === 'def_match';
  const left = shuffle(words).map((w) => ({ w, side: 'L', text: w.en, lang: 'en' }));
  const right = shuffle(words).map((w) => ({ w, side: 'R', text: isDef ? w.def : w.de, lang: isDef ? 'en' : 'de' }));
  const tiles = [...left, ...right];
  const mistakes = new Set();
  const confusions = [];
  let sel = null;
  let matched = 0;
  let finished = false;

  const makeTile = (t, i) => {
    t.el = h(
      'button',
      { type: 'button', class: `mtile ${isDef && t.side === 'R' ? 'is-def' : ''}`, lang: t.lang, onClick: () => tap(t) },
      h('kbd', { class: 'option-key', 'aria-hidden': 'true' }, String((i + 1) % 10)),
      h('span', null, t.text),
    );
    return t.el;
  };

  function tap(t) {
    if (finished || t.done) return;
    if (t.side === 'L' && store.state.settings.autoplay) speak(t.w.en);
    if (!sel || sel.side === t.side) {
      if (sel) sel.el.classList.remove('is-selected');
      sel = sel === t ? null : t;
      if (sel) sel.el.classList.add('is-selected');
      playSound('tap');
      return;
    }
    const a = sel;
    sel = null;
    a.el.classList.remove('is-selected');
    if (a.w.id === t.w.id) {
      for (const x of [a, t]) {
        x.done = true;
        x.el.classList.add('is-done');
        x.el.disabled = true;
      }
      matched += 1;
      playSound('match');
      haptic('light');
      if (matched === words.length) finish();
    } else {
      mistakes.add(a.w.id);
      mistakes.add(t.w.id);
      const l = a.side === 'L' ? a : t;
      const r = a.side === 'L' ? t : a;
      confusions.push(`${l.text} ≠ ${isDef ? r.w.en : r.text}`);
      for (const x of [a, t]) {
        x.el.classList.remove('is-wrong');
        void x.el.offsetWidth; // restart animation
        x.el.classList.add('is-wrong');
        setTimeout(() => x.el.classList.remove('is-wrong'), 650);
      }
      haptic('wrong');
    }
  }

  function finish() {
    finished = true;
    setTimeout(() => {
      api.submit({
        correct: mistakes.size === 0,
        match: true,
        mistakes: mistakes.size / 2,
        confusions,
        graded: words.map((w) => ({ id: w.id, grade: mistakes.has(w.id) ? 1 : 2 })),
      });
    }, 280);
  }

  const columns = isDef
    ? h('div', { class: 'match is-def' }, h('div', { class: 'match-words' }, left.map(makeTile)), h('div', { class: 'match-defs' }, right.map((t, i) => makeTile(t, i + left.length))))
    : h('div', { class: 'match' }, h('div', { class: 'match-col' }, left.map(makeTile)), h('div', { class: 'match-col' }, right.map((t, i) => makeTile(t, i + left.length))));

  root.append(instruction(item), columns);

  return {
    footer: 'none',
    select(i) {
      if (tiles[i]) tap(tiles[i]);
    },
  };
}
