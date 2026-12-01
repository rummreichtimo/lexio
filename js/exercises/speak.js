// Pronunciation practice with the browser's speech recognition.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { getWord } from '../core/vocab.js';
import { listenOnce, pronunciationMatches, stopSpeaking } from '../core/speech.js';
import { wordHead } from '../ui/wordview.js';
import { instruction } from './common.js';

export function mountSpeak(root, item, api) {
  const w = getWord(item.id);
  let tries = 0;
  let busy = false;
  let done = false;
  const status = h('p', { class: 'speak-status', 'aria-live': 'polite' }, 'Tippe auf das Mikrofon und sprich das Wort deutlich aus.');
  const mic = h('button', { type: 'button', class: 'mic-btn', 'aria-label': 'Aufnahme starten', onClick: start }, icon('mic', { size: 34 }));

  async function start() {
    if (busy || done) return;
    busy = true;
    stopSpeaking();
    mic.classList.add('is-listening');
    status.textContent = 'Ich höre zu …';
    try {
      const { alternatives } = await listenOnce();
      mic.classList.remove('is-listening');
      busy = false;
      tries += 1;
      if (pronunciationMatches(alternatives, w.en)) {
        done = true;
        status.textContent = `Erkannt: „${alternatives[0]}“`;
        mic.classList.add('is-ok');
        api.submit({ correct: true, wordId: w.id, speaking: true, noSrs: true, expected: w.en, given: alternatives[0] });
        return;
      }
      const heard = alternatives[0];
      status.textContent = heard ? `Verstanden habe ich „${heard}“. Versuch es noch einmal.` : 'Ich habe nichts verstanden. Versuch es noch einmal.';
      if (tries >= 3) {
        done = true;
        api.submit({ correct: false, wordId: w.id, speaking: true, noSrs: true, expected: w.en, given: heard || '—' });
      }
    } catch (err) {
      mic.classList.remove('is-listening');
      busy = false;
      status.textContent =
        err.code === 'not-allowed' || err.code === 'service-not-allowed'
          ? 'Kein Mikrofonzugriff. Erlaube das Mikrofon oder schalte Sprechübungen in den Einstellungen aus.'
          : 'Die Spracherkennung ist gerade nicht verfügbar. Du kannst die Übung überspringen.';
    }
  }

  root.append(instruction(item), h('div', { class: 'prompt prompt-word' }, wordHead(w, { speakSlow: true }), h('div', { class: 'prompt-pos' }, w.de)), h('div', { class: 'speak-zone' }, mic, status));

  return {
    footer: 'speak',
    skippable: false,
    destroy() {
      listenOnce.stop?.();
    },
  };
}
