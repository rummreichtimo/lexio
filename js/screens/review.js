// Practice hub: due reviews (SRS), mistake training and focused modes.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, card } from '../ui/components.js';
import { store } from '../core/store.js';
import { dueList, forecast, mistakeWords, difficultWords, learnedWords } from '../core/session.js';
import { customWords } from '../core/vocab.js';
import { hasEnglishVoice } from '../core/speech.js';
import { startPractice, startPlacement } from '../ui/launch.js';
import { router } from '../router.js';
import { fmt, plural, addDays, todayKey, weekdayShort, formatDate } from '../core/util.js';

export const title = 'Üben';

function forecastBars(counts) {
  const max = Math.max(1, ...counts);
  const today = todayKey();
  return h(
    'div',
    { class: 'forecast', role: 'img', 'aria-label': `Fällige Wörter in den nächsten 7 Tagen: ${counts.join(', ')}` },
    counts.map((n, i) => {
      const key = addDays(today, i);
      return h('div', { class: 'fc-col' },
        h('span', { class: 'fc-val' }, n ? fmt(n) : ''),
        h('div', { class: 'fc-track' }, h('div', { class: `fc-bar ${i === 0 ? 'is-today' : ''}`, style: { height: `${(n / max) * 100}%` } })),
        h('span', { class: 'fc-day' }, i === 0 ? 'Heute' : weekdayShort(key)),
      );
    }),
  );
}

function mode({ id, ic, tone, title: t, desc, count, enabled, reason }) {
  return h(
    'button',
    { type: 'button', class: `mode-card ${enabled ? '' : 'is-disabled'}`, disabled: !enabled, onClick: () => startPractice(id), 'aria-label': `${t}. ${enabled ? desc : reason}` },
    h('span', { class: `mode-icon tone-${tone}` }, icon(ic, { size: 24 })),
    h('span', { class: 'mode-title' }, t),
    h('span', { class: 'mode-desc' }, enabled ? desc : reason),
    count != null && enabled ? h('span', { class: 'mode-count' }, fmt(count)) : null,
  );
}

export function render() {
  const due = dueList().length;
  const fc = forecast(7);
  const mistakes = mistakeWords().length;
  const hard = difficultWords().length;
  const learned = learnedWords((w, p) => p.ok > 0).length;
  const anyLearned = learnedWords().length;
  const custom = customWords().length;

  const hero = card(
    [
      h('div', { class: 'review-hero-top' },
        h('div', null,
          h('p', { class: 'review-kicker' }, 'Spaced Repetition'),
          h('h2', null, due ? `${fmt(due)} ${due === 1 ? 'Wort' : 'Wörter'} fällig` : 'Nichts fällig'),
          h('p', { class: 'muted' }, due ? 'Wörter, die du bald vergessen würdest, kommen jetzt dran. Schwierige häufiger, sichere seltener.' : 'Super, dein Gedächtnis ist auf dem neuesten Stand. Unten siehst du, wann die nächsten Wörter fällig werden.'),
        ),
      ),
      forecastBars(fc),
      due ? button(due > 15 ? 'Wiederholen (15 Wörter)' : 'Wiederholung starten', { variant: 'primary', block: true, icon: 'repeat', onClick: () => startPractice('due') }) : null,
    ],
    { cls: 'review-hero' },
  );

  const modes = [
    { id: 'mistakes', ic: 'alert', tone: 'red', title: 'Fehlertraining', desc: `${plural(mistakes, 'offener Fehler', 'offene Fehler')} – erst erkennen, dann aktiv abrufen.`, count: mistakes, enabled: mistakes > 0, reason: 'Keine offenen Fehler. Sehr gut!' },
    { id: 'difficult', ic: 'target', tone: 'orange', title: 'Schwierige Wörter', desc: 'Wörter, die du öfter verwechselst oder vergisst.', count: hard, enabled: hard > 0, reason: 'Noch keine schwierigen Wörter erkannt.' },
    { id: 'active', ic: 'keyboard', tone: 'indigo', title: 'Aktiver Wortschatz', desc: 'Nur Eintippen und Lückentexte – vom Verstehen zum Verwenden.', enabled: learned >= 4, reason: 'Lerne zuerst mindestens 4 Wörter.' },
    { id: 'listening', ic: 'ear', tone: 'teal', title: 'Hörtraining', desc: 'Hören, verstehen, richtig schreiben.', enabled: hasEnglishVoice() && anyLearned >= 4 && store.state.settings.listening, reason: !hasEnglishVoice() ? 'Keine englische Stimme auf diesem Gerät – Anleitung in den Einstellungen.' : !store.state.settings.listening ? 'Hörübungen sind in den Einstellungen deaktiviert.' : 'Lerne zuerst mindestens 4 Wörter.' },
    { id: 'mixed', ic: 'shuffle', tone: 'blue', title: 'Gemischtes Training', desc: 'Freies Üben mit allen gelernten Wörtern.', enabled: anyLearned >= 4, reason: 'Lerne zuerst mindestens 4 Wörter.' },
    { id: 'custom', ic: 'plus', tone: 'green', title: 'Eigene Vokabeln', desc: `${plural(custom, 'eigenes Wort', 'eigene Wörter')} lernen und wiederholen.`, count: custom, enabled: custom > 0, reason: 'Füge in „Wörter“ eigene Vokabeln hinzu.' },
  ];

  const placement = store.state.profile.placement;
  const placementCard = card([
    h('div', { class: 'row-icon tone-blue' }, icon('cap', { size: 24 })),
    h('div', { class: 'grow' },
      h('h3', null, 'Einstufungstest'),
      h('p', { class: 'muted' }, placement ? `Zuletzt am ${formatDate(new Date(placement.date).toISOString().slice(0, 10))}: Start bei ${placement.level}. Ein neuer Test kann dich weiter nach vorne bringen.` : 'Bestimme dein Vokabelniveau und starte an der passenden Stelle.'),
    ),
    button(placement ? 'Erneut testen' : 'Test starten', { variant: 'secondary', size: 'sm', onClick: () => startPlacement({ onDone: () => router.go('path') }) }),
  ], { cls: 'row-card' });

  return h(
    'div',
    { class: 'page page-review' },
    h('header', { class: 'page-head' }, h('h1', null, 'Üben')),
    hero,
    h('h2', { class: 'section-title' }, 'Gezielt trainieren'),
    h('div', { class: 'mode-grid' }, modes.map(mode)),
    placementCard,
  );
}
