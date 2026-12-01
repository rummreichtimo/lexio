// Helpers shared by the exercise renderers.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

export const INSTRUCTIONS = {
  intro: ['Neues Wort', 'sparkle'],
  mc_en_de: ['Was bedeutet dieses Wort?', 'eye'],
  mc_de_en: ['Wähle das passende englische Wort', 'list'],
  def_mc: ['Welches Wort passt zu dieser Definition?', 'quote'],
  listen_mc: ['Hör zu und wähle die Bedeutung', 'ear'],
  listen_type: ['Schreib, was du hörst', 'ear'],
  cloze_mc: ['Welches Wort ergänzt den Satz?', 'list'],
  cloze_type: ['Ergänze den Satz', 'pen'],
  synonym: ['Finde das Synonym', 'shuffle'],
  antonym: ['Finde das Gegenteil', 'shuffle'],
  type_de_en: ['Übersetze ins Englische', 'keyboard'],
  type_en_de: ['Übersetze ins Deutsche', 'keyboard'],
  match: ['Verbinde die Wortpaare', 'link'],
  def_match: ['Ordne die Definitionen zu', 'link'],
  speak: ['Sprich das Wort aus', 'mic'],
};

export function instruction(item, extraBadge) {
  const [text, ic] = INSTRUCTIONS[item.type] || ['Aufgabe', 'info'];
  let badge = extraBadge || null;
  if (!badge) {
    if (item.retry) badge = ['Nochmal', 'repeat', 'orange'];
    else if (item.verify) badge = ['Kontrolle', 'check', 'blue'];
    else if (item.review) badge = ['Wiederholung', 'repeat', 'indigo'];
    else if (item.fresh && item.type !== 'intro') badge = ['Neu', 'sparkle', 'green'];
  }
  return h(
    'div',
    { class: 'ex-head' },
    badge ? h('span', { class: `ex-badge tone-${badge[2]}` }, icon(badge[1], { size: 14 }), badge[0]) : null,
    h('h2', { class: 'ex-title' }, h('span', { class: 'ex-title-icon' }, icon(ic, { size: 20 })), text),
  );
}

/** Pattern hint like "a _ _ _ _ _ _ _" for typed answers. */
export function letterHint(word, reveal = 1) {
  return word
    .split(' ')
    .map((part) =>
      part
        .split('')
        .map((ch, i) => (i < reveal || !/[a-z]/i.test(ch) ? ch : '_'))
        .join(' '),
    )
    .join('   ');
}
