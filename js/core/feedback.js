// Sound effects (synthesised with WebAudio, no asset files) and haptics.
import { store } from './store.js';

let ctx = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(c, freq, start, dur, { type = 'sine', gain = 0.11 } = {}) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(c.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

export function playSound(kind) {
  if (!store.state.settings.sounds) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  switch (kind) {
    case 'correct':
      tone(c, 659.25, t, 0.14);
      tone(c, 987.77, t + 0.08, 0.24);
      break;
    case 'wrong':
      tone(c, 233.08, t, 0.16, { type: 'triangle', gain: 0.13 });
      tone(c, 196.0, t + 0.1, 0.26, { type: 'triangle', gain: 0.12 });
      break;
    case 'match':
      tone(c, 783.99, t, 0.1, { gain: 0.08 });
      break;
    case 'complete':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, f, t + i * 0.09, 0.3, { gain: 0.09 }));
      break;
    case 'levelup':
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, f, t + i * 0.07, 0.35, { type: 'triangle', gain: 0.09 }));
      break;
    case 'tap':
      tone(c, 1200, t, 0.03, { gain: 0.025 });
      break;
    default:
      break;
  }
}

export function haptic(kind = 'light') {
  if (!store.state.settings.haptics || !navigator.vibrate) return;
  const patterns = { light: 8, success: 18, wrong: [28, 40, 28], celebrate: [20, 50, 20, 50, 40] };
  try {
    navigator.vibrate(patterns[kind] ?? 8);
  } catch {
    /* not allowed in this context */
  }
}
