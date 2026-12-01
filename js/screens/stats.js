// Statistics: all numbers come from the learner's own saved activity.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { segmented, progressBar, stageMeter, emptyState, button } from '../ui/components.js';
import { store } from '../core/store.js';
import { vocab, getWord, LEVELS } from '../core/vocab.js';
import { stageIndex, STAGES, difficultyScore, isLearned } from '../core/srs.js';
import { learnedCount, vocabularySize } from '../core/learning.js';
import { xpSeries, streakNow } from '../core/gamify.js';
import { forecast } from '../core/session.js';
import { openWordSheet } from './library.js';
import { router } from '../router.js';
import { fmt, pct, plural, formatDuration, addDays, todayKey, weekdayShort, formatDate, keyToUTC } from '../core/util.js';

export const title = 'Statistik';

const view = { range: 14 };

function niceMax(v) {
  if (v <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Column chart in HTML: hairline grid, ≤24px columns, hover/focus tooltip, table fallback. */
function columnChart({ data, valueLabel, unit, goal = null, label }) {
  const max = niceMax(Math.max(goal || 0, ...data.map((d) => d.v)));
  const ticks = [0, max / 2, max];
  const cols = data.map((d) =>
    h(
      'div',
      { class: 'col', tabindex: '0', role: 'img', 'aria-label': `${d.long}: ${fmt(d.v)} ${unit}` },
      h('div', { class: 'col-bar', style: { height: `${(d.v / max) * 100}%` } }),
      h('div', { class: 'col-tip', role: 'presentation' }, h('strong', null, `${fmt(d.v)} ${unit}`), h('span', null, d.long)),
      h('span', { class: `col-label ${d.hideLabel ? 'is-hidden' : ''}` }, d.short),
    ),
  );
  return h(
    'figure',
    { class: 'chart' },
    h('div', { class: 'chart-plot', role: 'group', 'aria-label': label },
      h('div', { class: 'chart-grid', 'aria-hidden': 'true' }, ticks.slice().reverse().map((t) => h('div', { class: 'grid-line' }, h('span', null, fmt(t))))),
      goal ? h('div', { class: 'goal-line', style: { bottom: `${(goal / max) * 100}%` }, 'aria-hidden': 'true' }, h('span', null, `Ziel ${goal}`)) : null,
      h('div', { class: 'chart-cols' }, cols),
    ),
    h('details', { class: 'chart-table' },
      h('summary', null, 'Als Tabelle anzeigen'),
      h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Tag'), h('th', null, valueLabel))),
        h('tbody', null, data.map((d) => h('tr', null, h('td', null, d.long), h('td', null, fmt(d.v))))),
      ),
    ),
  );
}

function heatmap(weeks = 18) {
  const today = todayKey();
  const dow = (new Date(keyToUTC(today)).getUTCDay() + 6) % 7; // Monday = 0
  // Columns are weeks (Mon–Sun); the last column is the current week.
  const start = addDays(today, 6 - dow - (weeks * 7 - 1));
  const cells = [];
  let active = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const key = addDays(start, i);
    const future = key > today;
    const xp = store.state.days[key]?.xp || 0;
    if (xp > 0) active += 1;
    const lvl = xp === 0 ? 0 : xp < 15 ? 1 : xp < 30 ? 2 : xp < 60 ? 3 : 4;
    cells.push(h('i', { class: `hm-cell l${lvl} ${future ? 'is-future' : ''}`, title: future ? '' : `${formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' })}: ${xp} XP` }));
  }
  return h(
    'figure',
    { class: 'heatmap-wrap' },
    h('div', { class: 'heatmap', role: 'img', 'aria-label': `Aktivität der letzten ${weeks} Wochen: an ${active} Tagen gelernt` }, cells),
    h('figcaption', { class: 'hm-legend' }, h('span', null, 'weniger'), [0, 1, 2, 3, 4].map((l) => h('i', { class: `hm-cell l${l}` })), h('span', null, 'mehr'), h('span', { class: 'hm-total' }, active === 1 ? '1 aktiver Tag' : `${active} aktive Tage`)),
  );
}

function stageBar() {
  const ws = store.state.words;
  const counts = [0, 0, 0, 0, 0];
  for (const w of vocab.all) counts[stageIndex(ws[w.id])] += 1;
  const learned = counts.slice(1);
  const total = learned.reduce((a, b) => a + b, 0);
  if (!total) return h('p', { class: 'muted' }, 'Sobald du Wörter lernst, siehst du hier, wie gefestigt sie sind.');
  const parts = learned.map((n, i) => ({ n, i: i + 1, share: n / total }));
  return h(
    'div',
    { class: 'stagebar-wrap' },
    h('div', { class: 'stagebar', role: 'img', 'aria-label': parts.map((p) => `${STAGES[p.i].label}: ${p.n}`).join(', ') },
      parts.filter((p) => p.n > 0).map((p) => h('div', { class: `sb-part s${p.i}`, style: { flexGrow: String(p.n) }, title: `${STAGES[p.i].label}: ${fmt(p.n)} (${pct(p.share)})` }, p.share >= 0.1 ? h('span', null, pct(p.share)) : null)),
    ),
    h('ul', { class: 'sb-legend' }, parts.map((p) => h('li', null, h('i', { class: `sb-key s${p.i}` }), h('span', null, STAGES[p.i].label), h('strong', null, fmt(p.n))))),
    h('p', { class: 'muted small' }, `${fmt(counts[0])} Wörter der Bibliothek sind noch neu.`),
  );
}

function levelBars() {
  const ws = store.state.words;
  return h(
    'ul',
    { class: 'level-bars' },
    LEVELS.map((L) => {
      const list = vocab.byLevel[L];
      const learned = list.filter((w) => ws[w.id]?.ok > 0).length;
      return h('li', null,
        h('span', { class: `lvl-chip lvl-${L.toLowerCase()} is-small` }, L),
        progressBar(learned / Math.max(1, list.length), { color: { B1: 'green', B2: 'blue', C1: 'indigo', C2: 'orange' }[L], label: `${L}: ${learned} von ${list.length}` }),
        h('span', { class: 'lb-count' }, `${fmt(learned)} / ${fmt(list.length)}`),
      );
    }),
  );
}

function tile(label, value, sub, ic, tone) {
  return h('div', { class: 'stat-tile' }, h('span', { class: `stat-ico tone-${tone}` }, icon(ic, { size: 18, fill: true })), h('span', { class: 'stat-label' }, label), h('strong', { class: 'stat-value' }, value), sub ? h('span', { class: 'stat-sub' }, sub) : null);
}

export function render() {
  const s = store.state;
  const k = s.counters;
  const size = vocabularySize();
  const learned = learnedCount();
  const mastered = Object.values(s.words).filter((p) => stageIndex(p) === 4).length;
  const acc = k.answers ? k.correct / k.answers : null;

  if (!k.sessions && !learned) {
    return h('div', { class: 'page page-stats' },
      h('header', { class: 'page-head' }, h('h1', null, 'Statistik')),
      emptyState({ icon: 'chart', title: 'Noch keine Daten', text: 'Schließe deine erste Lektion ab – danach siehst du hier deinen echten Lernfortschritt.', action: button('Zum Lernpfad', { icon: 'path', onClick: () => router.go('path') }) }),
    );
  }

  const series = xpSeries(view.range);
  const xpData = series.map((d, i) => ({
    v: d.xp,
    short: view.range <= 14 ? weekdayShort(d.key) : i % 5 === 4 || i === series.length - 1 ? formatDate(d.key, { day: 'numeric', month: 'numeric' }) : '',
    long: formatDate(d.key, { weekday: 'long', day: 'numeric', month: 'long' }),
  }));
  const rangeXp = series.reduce((a, d) => a + d.xp, 0);
  const last7 = xpSeries(7).map((d) => d.log).filter(Boolean);
  const acc7 = last7.reduce((a, l) => a + l.answers, 0) ? last7.reduce((a, l) => a + l.correct, 0) / last7.reduce((a, l) => a + l.answers, 0) : null;

  const fc = forecast(7);
  const fcData = fc.map((v, i) => {
    const key = addDays(todayKey(), i);
    return { v, short: i === 0 ? 'Heute' : weekdayShort(key), long: i === 0 ? 'Heute (inkl. überfällig)' : formatDate(key, { weekday: 'long', day: 'numeric', month: 'long' }) };
  });

  const hard = vocab.all
    .filter((w) => isLearned(s.words[w.id]) && (s.words[w.id].bad || 0) > 0)
    .sort((a, b) => difficultyScore(s.words[b.id]) - difficultyScore(s.words[a.id]))
    .slice(0, 8);

  const chartXp = h('div', { class: 'chart-host' });
  const drawXp = () => chartXp.replaceChildren(columnChart({ data: xpData, valueLabel: 'XP', unit: 'XP', goal: s.settings.dailyGoal, label: `XP pro Tag, letzte ${view.range} Tage` }));
  drawXp();

  return h(
    'div',
    { class: 'page page-stats' },
    h('header', { class: 'page-head' }, h('h1', null, 'Statistik')),
    h('div', { class: 'stat-grid' },
      tile('Wörter gelernt', fmt(learned), size.assumed ? `+ ${fmt(size.assumed)} aus Einstufung` : null, 'book', 'indigo'),
      tile('Passiver Wortschatz', fmt(size.passive), 'sicher verstanden', 'eye', 'blue'),
      tile('Aktiver Wortschatz', fmt(size.active), 'sicher verwendet', 'pen', 'green'),
      tile('Gemeistert', fmt(mastered), 'Intervall ≥ 45 Tage', 'crown', 'orange'),
      tile('Genauigkeit', acc == null ? '–' : pct(acc), acc7 == null ? 'gesamt' : `letzte 7 Tage: ${pct(acc7)}`, 'target', 'green'),
      tile('Lernzeit', formatDuration(k.seconds), `${fmt(k.sessions)} Sessions`, 'clock', 'teal'),
      tile('Lektionen', fmt(k.lessons), `${fmt(k.perfect)} fehlerfrei`, 'star', 'yellow'),
      tile('Serie', plural(streakNow(), 'Tag', 'Tage'), `Rekord: ${plural(s.streak.best, 'Tag', 'Tage')}`, 'flame', 'orange'),
    ),

    h('section', { class: 'card' },
      h('div', { class: 'card-head' },
        h('div', null, h('h3', null, 'XP pro Tag'), h('p', { class: 'muted small' }, `${fmt(rangeXp)} XP in ${view.range} Tagen`)),
        segmented([{ value: 7, label: '7 T' }, { value: 14, label: '14 T' }, { value: 30, label: '30 T' }], view.range, (v) => { view.range = v; router.refresh(); }, { label: 'Zeitraum', cls: 'is-compact' }),
      ),
      chartXp,
    ),

    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Aktivität')), heatmap()),

    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Lernstand deiner Wörter')), stageBar()),

    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Gelernt nach Niveau')), levelBars()),

    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('div', null, h('h3', null, 'Anstehende Wiederholungen'), h('p', { class: 'muted small' }, 'Fällige Wörter in den nächsten 7 Tagen'))),
      columnChart({ data: fcData, valueLabel: 'Wörter', unit: 'Wörter', label: 'Fällige Wiederholungen nächste 7 Tage' }),
    ),

    hard.length
      ? h('section', { class: 'card' },
          h('div', { class: 'card-head' }, h('h3', null, 'Deine schwierigsten Wörter')),
          h('ul', { class: 'word-list' }, hard.map((w) => {
            const p = s.words[w.id];
            return h('li', null, h('button', { type: 'button', class: 'word-row', onClick: () => openWordSheet(w) },
              h('div', { class: 'word-row-main' }, h('strong', { lang: 'en' }, w.en), h('span', null, w.de)),
              h('div', { class: 'word-row-side' }, h('span', { class: 'muted small' }, `${p.bad}× falsch`), stageMeter(stageIndex(p))),
            ));
          })),
        )
      : null,
  );
}
