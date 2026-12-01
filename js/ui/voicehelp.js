// Platform-specific help when the device has no English text-to-speech voice.
import { h } from './dom.js';

function platform() {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  if (/windows/i.test(ua)) return 'windows';
  if (/mac os x|macintosh/i.test(ua)) return 'mac';
  return 'other';
}

const STEPS = {
  windows: [
    'Öffne die Windows-Einstellungen → „Zeit und Sprache“ → „Sprache und Region“.',
    'Wähle „Sprache hinzufügen“ und installiere „Englisch (Vereinigtes Königreich)“ oder „Englisch (USA)“ – dabei „Text-zu-Sprache“ aktiviert lassen.',
    'Starte den Browser bzw. die App danach neu.',
  ],
  mac: [
    'Öffne Systemeinstellungen → „Bedienungshilfen“ → „Gesprochene Inhalte“.',
    'Unter „Systemstimme“ → „Stimmen verwalten“ eine englische Stimme laden (z. B. Daniel oder Samantha).',
  ],
  ios: [
    'Öffne Einstellungen → „Bedienungshilfen“ → „Gesprochene Inhalte“ → „Stimmen“ → „Englisch“.',
    'Lade eine Stimme, am besten eine „Erweitert“- oder „Premium“-Variante.',
  ],
  android: [
    'Öffne Einstellungen → „System“ → „Sprachen“ → „Sprachausgabe“.',
    'Wähle „Sprachausgabe von Google“ und lade unter „Sprachdaten installieren“ Englisch herunter.',
  ],
  other: ['Installiere in den Systemeinstellungen deines Geräts eine englische Sprachausgabe-Stimme.'],
};

export function voiceHelp() {
  const p = platform();
  return h(
    'div',
    { class: 'voice-help' },
    h('p', null, 'Auf diesem Gerät ist keine englische Stimme installiert. Damit die Aussprache stimmt, liest Lexio nichts mit einer deutschen Stimme vor – Vorlesen und Hörübungen sind deshalb pausiert.'),
    h('ol', null, STEPS[p].map((s) => h('li', null, s))),
    p === 'windows' || p === 'mac' || p === 'other'
      ? h('p', { class: 'muted small' }, 'Alternativ: Öffne Lexio in Chrome oder Edge – dort sind kostenlose englische Online-Stimmen bereits eingebaut. Auf iPhone und Android sind englische Stimmen meist vorhanden.')
      : null,
  );
}
