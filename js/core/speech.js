// Text-to-speech and speech recognition via the free Web Speech API.
import { store } from './store.js';
import { canonEn, editDistance } from './answer.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

// `loaded` turns true once the browser has reported its voice list (Chrome delivers it asynchronously).
export const tts = { supported: !!(synth && window.SpeechSynthesisUtterance), voices: [], loaded: false };
export const stt = { supported: !!Recognition };

function loadVoices() {
  tts.voices = synth?.getVoices?.() || [];
  if (tts.voices.length) tts.loaded = true;
}

export function initSpeech() {
  if (!tts.supported) return;
  loadVoices();
  const onChange = () => {
    loadVoices();
    window.dispatchEvent(new CustomEvent('lexio:voices'));
  };
  if (synth.addEventListener) synth.addEventListener('voiceschanged', onChange);
  else synth.onvoiceschanged = onChange;
  // Some browsers never fire voiceschanged when the list is static: settle after a moment.
  setTimeout(() => {
    loadVoices();
    tts.loaded = true;
    window.dispatchEvent(new CustomEvent('lexio:voices'));
  }, 1500);
}

const langOf = (v) => (v.lang || '').replace('_', '-').toLowerCase();

/** Only voices that really speak English — a German voice must never read English words. */
export function englishVoices() {
  return tts.voices.filter((v) => langOf(v).startsWith('en'));
}

export const hasEnglishVoice = () => tts.supported && englishVoices().length > 0;

/** True when we know for sure that this device has no English voice. */
export const missingEnglishVoice = () => tts.supported && tts.loaded && !englishVoices().length;

const NOVELTY = /(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|grandma|grandpa|rocko|shelley|eddy|flo|reed|sandy|eloquence|compact)/i;

function quality(v, accent) {
  const l = langOf(v);
  let q = 0;
  if (l === accent.toLowerCase()) q += 6;
  else if (l === 'en-gb' || l === 'en-us') q += 2;
  if (/(natural|neural|online|premium|enhanced|siri)/i.test(v.name)) q += 5;
  if (/google/i.test(v.name)) q += 3;
  if (/(daniel|serena|kate|oliver|arthur|samantha|ava|allison|libby|sonia|ryan|aria|jenny|guy|hazel|george|susan|zira|mark|david)/i.test(v.name)) q += 1;
  if (NOVELTY.test(v.name)) q -= 10;
  return q;
}

export function pickVoice() {
  const s = store.state.settings;
  const en = englishVoices();
  if (!en.length) return null;
  if (s.voice) {
    const chosen = en.find((v) => v.voiceURI === s.voice || v.name === s.voice);
    if (chosen) return chosen;
  }
  return en.slice().sort((a, b) => quality(b, s.accent) - quality(a, s.accent))[0];
}

let warned = false;
function warnNoVoice() {
  if (warned) return;
  warned = true;
  window.dispatchEvent(new CustomEvent('lexio:no-english-voice'));
}

function utter(text, voice, slow) {
  const s = store.state.settings;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = Math.max(0.5, Math.min(1.3, (s.rate || 0.9) * (slow ? 0.62 : 1)));
  return new Promise((resolve) => {
    const done = () => resolve(true);
    u.onend = done;
    u.onerror = done;
    setTimeout(done, 9000);
    if (synth.speaking || synth.pending) {
      synth.cancel();
      // Chrome/Safari can drop an utterance queued in the same tick as cancel().
      setTimeout(() => synth.speak(u), 40);
    } else {
      // Called synchronously so iOS accepts it as part of the user's tap.
      synth.speak(u);
    }
  });
}

/** Read English text aloud. Resolves false when no English voice is available. */
export function speak(text, { slow = false } = {}) {
  if (!tts.supported || !text) return Promise.resolve(false);
  if (!tts.voices.length) loadVoices();
  const voice = pickVoice();
  if (voice) return utter(text, voice, slow);
  if (tts.loaded) {
    warnNoVoice();
    return Promise.resolve(false);
  }
  // Voice list not delivered yet: wait briefly, then decide.
  return new Promise((resolve) => {
    setTimeout(() => {
      loadVoices();
      const v = pickVoice();
      if (v) utter(text, v, slow).then(resolve);
      else {
        tts.loaded = true;
        warnNoVoice();
        resolve(false);
      }
    }, 700);
  });
}

export function stopSpeaking() {
  if (tts.supported) synth.cancel();
}

/**
 * Listen once and return recognised alternatives.
 * Resolves { alternatives: string[] } or rejects with an Error whose .code is the browser's error.
 */
export function listenOnce({ timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!Recognition) {
      const e = new Error('Spracherkennung wird von diesem Browser nicht unterstützt.');
      e.code = 'unsupported';
      reject(e);
      return;
    }
    const rec = new Recognition();
    rec.lang = store.state.settings.accent;
    rec.interimResults = false;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    let settled = false;
    const finish = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { rec.stop(); } catch { /* already stopped */ }
      fn(arg);
    };
    const timer = setTimeout(() => finish(resolve, { alternatives: [] }), timeout);
    rec.onresult = (ev) => {
      const alts = [];
      for (const res of ev.results) for (const alt of res) alts.push(alt.transcript);
      finish(resolve, { alternatives: alts });
    };
    rec.onerror = (ev) => {
      const e = new Error(ev.error === 'not-allowed' ? 'Kein Zugriff auf das Mikrofon.' : 'Die Spracherkennung ist fehlgeschlagen.');
      e.code = ev.error;
      finish(reject, e);
    };
    rec.onend = () => finish(resolve, { alternatives: [] });
    try {
      rec.start();
    } catch (err) {
      finish(reject, err);
    }
    listenOnce.stop = () => finish(resolve, { alternatives: [] });
  });
}

/** Did any recognised alternative match the target word or phrase closely enough? */
export function pronunciationMatches(alternatives, target) {
  const t = canonEn(target).replace(/ /g, '');
  for (const alt of alternatives) {
    const a = canonEn(alt).replace(/ /g, '');
    if (!a) continue;
    if (a === t || a.includes(t)) return true;
    const allowed = t.length < 5 ? 1 : t.length < 10 ? 2 : 3;
    if (editDistance(a, t) <= allowed) return true;
  }
  return false;
}
