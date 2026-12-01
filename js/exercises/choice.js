// Multiple-choice exercises: meaning, translation, definition, listening, cloze, synonyms, antonyms.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { getWord, distractors } from '../core/vocab.js';
import { speak } from '../core/speech.js';
import { speakerButton } from '../ui/components.js';
import { wordHead, posLabel } from '../ui/wordview.js';
import { instruction } from './common.js';
import { shuffle, pick } from '../core/util.js';
import { store } from '../core/store.js';
import { playSound } from '../core/feedback.js';

const lower = (s) => s.toLowerCase();

export function listenPrompt(text) {
  return h(
    'div',
    { class: 'prompt prompt-listen' },
    speakerButton(text, { label: 'Anhören', cls: 'is-hero', size: 34 }),
    speakerButton(text, { slow: true, cls: 'is-hero-slow', size: 24 }),
  );
}

export function clozeSentence(w, blankEl) {
  const c = w.cloze;
  return h('p', { class: 'cloze', lang: 'en' }, c.before, blankEl, c.after);
}

function enOptions(w, n = 3) {
  return distractors(w, n).map((x) => ({ text: x.en, ok: false, w: x, lang: 'en' }));
}

export function mountChoice(root, item, api) {
  const w = getWord(item.id);
  const s = store.state.settings;
  let prompt;
  let options;
  let onShow = null;
  let reveal = null;
  let title = null;

  switch (item.type) {
    case 'mc_en_de':
      prompt = h('div', { class: 'prompt prompt-word' }, wordHead(w), h('div', { class: 'prompt-pos' }, posLabel(w)));
      options = [{ text: w.de, ok: true, w, lang: 'de' }, ...distractors(w, 3, { field: 'de' }).map((x) => ({ text: x.de, ok: false, w: x, lang: 'de' }))];
      if (s.autoplay) onShow = () => speak(w.en);
      break;

    case 'mc_de_en':
      prompt = h('div', { class: 'prompt prompt-de' }, h('div', { class: 'prompt-big', lang: 'de' }, w.de), h('div', { class: 'prompt-pos' }, posLabel(w)));
      options = [{ text: w.en, ok: true, w, lang: 'en' }, ...enOptions(w)];
      break;

    case 'def_mc':
      prompt = h('figure', { class: 'prompt prompt-def' }, h('blockquote', { lang: 'en' }, w.def), h('figcaption', null, posLabel(w)));
      options = [{ text: w.en, ok: true, w, lang: 'en' }, ...enOptions(w)];
      break;

    case 'listen_mc':
      prompt = listenPrompt(w.en);
      options = [{ text: w.de, ok: true, w, lang: 'de' }, ...distractors(w, 3, { field: 'de' }).map((x) => ({ text: x.de, ok: false, w: x, lang: 'de' }))];
      onShow = () => speak(w.en);
      reveal = () => prompt.append(h('div', { class: 'listen-reveal', lang: 'en' }, w.en));
      break;

    case 'cloze_mc': {
      const blank = h('span', { class: 'blank', 'aria-label': 'Lücke' }, ' '.repeat(8));
      prompt = h('div', { class: 'prompt prompt-cloze' }, clozeSentence(w, blank), h('div', { class: 'cloze-hint' }, icon('bulb', { size: 16 }), h('span', null, w.de)));
      options = [{ text: w.en, ok: true, w, lang: 'en' }, ...enOptions(w)];
      reveal = (ok) => {
        blank.textContent = w.cloze.target;
        blank.classList.add(ok ? 'is-correct' : 'is-revealed');
      };
      break;
    }

    case 'synonym': {
      const syn = pick(w.syn);
      if (Math.random() < 0.5) {
        title = 'Welches Wort bedeutet ungefähr dasselbe?';
        prompt = h('div', { class: 'prompt prompt-word' }, wordHead(w, { size: 'md' }));
        const bad = distractors(w, 6).map((x) => x.en).filter((t) => !w.syn.map(lower).includes(lower(t))).slice(0, 3);
        options = [{ text: syn, ok: true, w, lang: 'en' }, ...bad.map((t) => ({ text: t, ok: false, lang: 'en' }))];
      } else {
        title = `Welches Wort ist ein Synonym für „${syn}“?`;
        prompt = h('div', { class: 'prompt prompt-de' }, h('div', { class: 'prompt-big', lang: 'en' }, syn));
        const bad = distractors(w, 8)
          .filter((x) => lower(x.en) !== lower(syn) && !x.syn.map(lower).includes(lower(syn)))
          .slice(0, 3);
        options = [{ text: w.en, ok: true, w, lang: 'en' }, ...bad.map((x) => ({ text: x.en, ok: false, w: x, lang: 'en' }))];
      }
      break;
    }

    case 'antonym': {
      const ant = pick(w.ant);
      title = `Was ist das Gegenteil von „${w.en}“?`;
      prompt = h('div', { class: 'prompt prompt-word' }, wordHead(w, { size: 'md' }));
      const pool = [...w.syn.slice(0, 1), ...distractors(w, 6).map((x) => x.en)];
      const bad = pool.filter((t) => !w.ant.map(lower).includes(lower(t))).slice(0, 3);
      options = [{ text: ant, ok: true, w, lang: 'en' }, ...bad.map((t) => ({ text: t, ok: false, lang: 'en' }))];
      break;
    }

    default:
      prompt = h('div', { class: 'prompt' }, w.en);
      options = [{ text: w.de, ok: true, w, lang: 'de' }];
  }

  options = shuffle(options);
  const correctOpt = options.find((o) => o.ok);
  let selected = -1;
  let locked = false;

  const long = options.some((o) => o.text.length > 26);
  const buttons = options.map((o, i) =>
    h(
      'button',
      {
        type: 'button',
        class: 'option',
        lang: o.lang,
        'aria-pressed': 'false',
        onClick: () => choose(i),
      },
      h('kbd', { class: 'option-key', 'aria-hidden': 'true' }, String(i + 1)),
      h('span', { class: 'option-text' }, o.text),
    ),
  );

  function choose(i) {
    if (locked || i < 0 || i >= options.length) return;
    selected = i;
    buttons.forEach((b, j) => {
      b.classList.toggle('is-selected', j === i);
      b.setAttribute('aria-pressed', String(j === i));
    });
    playSound('tap');
    if (s.autoplay && options[i].lang === 'en' && item.type !== 'synonym' && item.type !== 'antonym') speak(options[i].text);
    api.ready(true);
  }

  const head = instruction(item);
  if (title) head.querySelector('.ex-title').lastChild.textContent = title;

  root.append(head, prompt, h('div', { class: `options ${long ? 'is-list' : 'is-grid'}`, role: 'group', 'aria-label': 'Antwortmöglichkeiten' }, buttons));

  return {
    footer: 'check',
    skippable: true,
    onShow,
    select: choose,
    check() {
      if (selected < 0) return null;
      locked = true;
      const o = options[selected];
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (options[j].ok) b.classList.add('is-correct');
        else if (j === selected) b.classList.add('is-wrong');
      });
      reveal?.(o.ok);
      return {
        correct: o.ok,
        given: o.text,
        expected: correctOpt.text,
        wordId: w.id,
        chosenWordId: !o.ok && o.w && o.w.id !== w.id ? o.w.id : null,
      };
    },
    giveUp() {
      locked = true;
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (options[j].ok) b.classList.add('is-correct');
      });
      reveal?.(false);
      return { correct: false, given: '', expected: correctOpt.text, wordId: w.id, gaveUp: true };
    },
  };
}
