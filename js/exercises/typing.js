// Typed answers: DE→EN, EN→DE, cloze with free input, dictation.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { getWord, vocab } from '../core/vocab.js';
import { speak } from '../core/speech.js';
import { wordHead, posLabel } from '../ui/wordview.js';
import { instruction, letterHint } from './common.js';
import { listenPrompt, clozeSentence } from './choice.js';
import { checkAnswer, canonEn, canonDe } from '../core/answer.js';
import { store } from '../core/store.js';
import { tier } from '../core/session.js';

export function mountTyping(root, item, api) {
  const w = getWord(item.id);
  const s = store.state.settings;
  const showHint = item.hint ?? tier() < 2;
  let lang = 'en';
  let accepted = [w.en];
  let prompt;
  let onShow = null;
  let placeholder = 'Auf Englisch eingeben';
  let inline = false;
  let hintLine = null;

  const input = h('input', {
    type: 'text',
    class: 'answer-input',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'done',
    'aria-label': 'Deine Antwort',
  });

  switch (item.type) {
    case 'type_de_en':
      prompt = h(
        'div',
        { class: 'prompt prompt-de' },
        h('div', { class: 'prompt-big', lang: 'de' }, w.de),
        h('div', { class: 'prompt-pos' }, posLabel(w)),
        w.def ? h('p', { class: 'prompt-defhint', lang: 'en' }, w.def) : null,
      );
      if (showHint) hintLine = letterHint(w.en);
      break;

    case 'type_en_de':
      lang = 'de';
      accepted = [w.de, ...w.alt];
      placeholder = 'Auf Deutsch eingeben';
      prompt = h('div', { class: 'prompt prompt-word' }, wordHead(w), h('div', { class: 'prompt-pos' }, posLabel(w)));
      if (s.autoplay) onShow = () => speak(w.en);
      break;

    case 'cloze_type':
      inline = true;
      accepted = [w.cloze.target];
      input.classList.add('is-inline');
      input.style.width = `${Math.max(5, w.cloze.target.length + 2)}ch`;
      placeholder = showHint ? `${w.cloze.target[0]}…` : '';
      prompt = h(
        'div',
        { class: 'prompt prompt-cloze' },
        clozeSentence(w, input),
        h('div', { class: 'cloze-hint' }, icon('bulb', { size: 16 }), h('span', null, w.de)),
      );
      break;

    case 'listen_type':
      prompt = listenPrompt(w.en);
      placeholder = 'Was hast du gehört?';
      onShow = () => speak(w.en);
      break;

    default:
      break;
  }

  input.placeholder = placeholder;
  input.lang = lang;
  input.addEventListener('input', () => api.ready(input.value.trim().length > 0));

  root.append(instruction(item), prompt);
  if (!inline) {
    root.append(h('div', { class: 'answer-wrap' }, input, hintLine ? h('div', { class: 'answer-hint', 'aria-label': 'Hinweis: Anfangsbuchstabe und Länge' }, hintLine) : null));
  }

  const isOtherWord =
    lang === 'en'
      ? (c) => {
          const o = vocab.enKeys.get(c);
          return !!o && o.id !== w.id;
        }
      : (c) => {
          const list = vocab.deKeys.get(c);
          return !!list && !list.some((x) => x.id === w.id);
        };

  function otherWordFor(val) {
    if (lang === 'en') {
      const o = vocab.enKeys.get(canonEn(val));
      return o && o.id !== w.id ? o : null;
    }
    const list = vocab.deKeys.get(canonDe(val));
    return list && !list.some((x) => x.id === w.id) ? list[0] : null;
  }

  return {
    footer: 'check',
    skippable: true,
    onShow,
    focus() {
      // Small delay lets iOS finish the transition before raising the keyboard.
      setTimeout(() => input.focus({ preventScroll: true }), 60);
    },
    check() {
      const val = input.value.trim();
      if (!val) return null;
      const r = checkAnswer(val, accepted, { lang, tolerance: s.tolerance, isOtherWord });
      let close = false;
      let note = null;

      if (!r.ok && item.type === 'cloze_type') {
        const r2 = checkAnswer(val, [w.en], { lang: 'en', tolerance: s.tolerance });
        if (r2.ok) {
          close = true;
          note = `Im Satz braucht es die Form „${w.cloze.target}“.`;
        }
      }
      if (!r.ok && item.type === 'type_de_en') {
        const viaSyn = checkAnswer(val, w.syn, { lang: 'en', tolerance: 'strict' });
        const other = vocab.enKeys.get(canonEn(val));
        const sameMeaning = other && other.id !== w.id && [...other._de].some((k) => w._de.has(k));
        if ((viaSyn.ok && viaSyn.exact) || sameMeaning) {
          close = true;
          note = `„${val}“ passt auch – gesucht war hier aber „${w.en}“.`;
        }
      }

      const ok = r.ok || close;
      input.readOnly = true;
      input.classList.add(ok ? 'is-correct' : 'is-wrong');
      if (inline && !ok) {
        input.value = w.cloze.target;
        input.classList.add('is-revealed');
      }
      const expected = item.type === 'cloze_type' ? w.cloze.target : r.matched || accepted[0];
      return {
        correct: ok,
        typo: r.typo,
        close,
        note,
        given: val,
        expected: ok ? expected : accepted[0],
        wordId: w.id,
        chosenWordId: !ok ? otherWordFor(val)?.id || null : null,
        typed: true,
      };
    },
    giveUp() {
      input.readOnly = true;
      if (inline) {
        input.value = w.cloze.target;
        input.classList.add('is-revealed');
      }
      return { correct: false, given: '', expected: accepted[0], wordId: w.id, gaveUp: true, typed: true };
    },
  };
}
