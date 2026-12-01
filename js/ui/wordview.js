// Shared presentation of a vocabulary entry (intro card, feedback, library detail).
import { h, highlight } from './dom.js';
import { speakerButton, levelChip } from './components.js';
import { POS_LABEL, topicTitle } from '../core/vocab.js';

export function posLabel(w) {
  return POS_LABEL[w.pos] || w.pos;
}

export function exampleEl(w, { speakable = true, cls = '' } = {}) {
  if (!w.ex) return null;
  return h(
    'p',
    { class: `example ${cls}` },
    speakable ? speakerButton(w.ex, { label: 'Beispielsatz vorlesen', size: 18, cls: 'is-inline' }) : null,
    h('span', { lang: 'en' }, highlight(w.ex, w.cloze?.target || w.en)),
  );
}

export function chips(list, cls = '') {
  if (!list?.length) return null;
  return h('div', { class: `chip-row ${cls}` }, list.map((s) => h('span', { class: 'chip', lang: 'en' }, s)));
}

/** Headline: English word, IPA, speaker. */
export function wordHead(w, { size = 'lg', speakSlow = false } = {}) {
  return h(
    'div',
    { class: `word-head is-${size}` },
    h('div', { class: 'word-head-row' },
      speakerButton(w.en, { label: `„${w.en}“ vorlesen`, cls: 'is-primary' }),
      speakSlow ? speakerButton(w.en, { slow: true, cls: 'is-soft' }) : null,
      h('span', { class: 'word-en', lang: 'en' }, w.en),
    ),
    w.ipa ? h('div', { class: 'word-ipa', lang: 'en' }, `/${w.ipa}/`) : null,
  );
}

export function metaRow(w, { topic = false } = {}) {
  return h(
    'div',
    { class: 'word-meta' },
    levelChip(w.level, { small: true }),
    h('span', null, posLabel(w)),
    topic ? h('span', null, topicTitle(w.topic)) : null,
  );
}

/** Full explanation block used after a wrong answer and in the library. */
export function explanation(w, { showHead = true } = {}) {
  return h(
    'div',
    { class: 'explain' },
    showHead
      ? h('div', { class: 'explain-head' },
          speakerButton(w.en, { size: 18, cls: 'is-inline' }),
          h('strong', { lang: 'en' }, w.en),
          h('span', { class: 'explain-eq' }, '='),
          h('span', null, w.de),
        )
      : null,
    w.alt.length ? h('div', { class: 'explain-alt' }, `Auch: ${w.alt.join(', ')}`) : null,
    w.def ? h('p', { class: 'explain-def', lang: 'en' }, w.def) : null,
    exampleEl(w, { cls: 'is-compact' }),
  );
}
