// Introduction card for a new word (not graded).
import { h } from '../ui/dom.js';
import { getWord } from '../core/vocab.js';
import { speak } from '../core/speech.js';
import { wordHead, metaRow, exampleEl, chips } from '../ui/wordview.js';
import { instruction } from './common.js';
import { store } from '../core/store.js';

export function mountIntro(root, item) {
  const w = getWord(item.id);
  root.append(
    instruction(item),
    h(
      'article',
      { class: 'intro-card' },
      metaRow(w),
      wordHead(w, { speakSlow: true }),
      h('div', { class: 'intro-de' }, w.de),
      w.alt.length ? h('div', { class: 'intro-alt' }, `Auch: ${w.alt.join(', ')}`) : null,
      w.def ? h('p', { class: 'intro-def', lang: 'en' }, w.def) : null,
      exampleEl(w),
      w.syn.length ? h('div', { class: 'intro-rel' }, h('span', { class: 'intro-rel-label' }, 'Synonyme'), chips(w.syn)) : null,
      w.ant.length ? h('div', { class: 'intro-rel' }, h('span', { class: 'intro-rel-label' }, 'Gegenteil'), chips(w.ant)) : null,
    ),
  );
  return {
    footer: 'continue',
    onShow: store.state.settings.autoplay ? () => speak(w.en) : null,
  };
}
