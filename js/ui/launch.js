// Starting sessions: path nodes, practice modes, placement and jump tests.
import { h } from './dom.js';
import { startSession } from './player.js';
import { toast } from './components.js';
import { store } from '../core/store.js';
import { getWord, LEVELS } from '../core/vocab.js';
import { getPath, unitOf, markNodeDone, nodeTitle, NODE_META } from '../core/path.js';
import {
  buildLesson, buildNodeReview, buildTest, buildDueReview, buildMistakes, buildDifficult,
  buildListening, buildActive, buildMixed, buildCustom, createPlacement, buildJump,
} from '../core/session.js';
import { applyTested, assumeKnown, markForRelearn } from '../core/learning.js';
import { isLearned } from '../core/srs.js';
import { pct } from '../core/util.js';

export function startNode(node, { profi = false } = {}) {
  const unit = unitOf(node);
  const words = node.words.map(getWord).filter(Boolean);
  const meta = NODE_META[node.kind];
  let items;
  let kind = node.kind;
  let passMark = null;
  let requeue = true;
  const title = unit ? `${unit.title} · ${nodeTitle(node)}` : `${node.id.split(':')[0]} · ${meta.label}`;

  if (node.kind === 'lesson') {
    items = buildLesson(node, { profi });
    if (profi) kind = 'profi';
  } else if (node.kind === 'review') {
    items = buildNodeReview(node);
  } else if (node.kind === 'test') {
    items = buildTest(words, Math.min(16, words.length));
    passMark = meta.pass;
    requeue = false;
  } else {
    const ws = store.state.words;
    const learned = words.filter((w) => isLearned(ws[w.id]));
    const pool = learned.length >= 24 ? learned : words;
    items = buildTest(pool, Math.min(24, pool.length));
    passMark = meta.pass;
    requeue = false;
  }
  if (!items.length) {
    toast('Für diese Station gibt es gerade keine Aufgaben.', { icon: 'info' });
    return;
  }
  startSession({
    kind,
    title,
    items,
    requeue,
    passMark,
    allowKnown: node.kind === 'lesson' && !profi,
    onFinish: (sum) => {
      if (sum.passed) markNodeDone(node, { acc: sum.acc, profi });
      return {};
    },
    retry: () => startNode(node, { profi }),
  });
}

export const PRACTICE_MODES = {
  due: { title: 'Fällige Wiederholung', build: () => buildDueReview(15) },
  mistakes: { title: 'Fehlertraining', build: () => buildMistakes(10) },
  difficult: { title: 'Schwierige Wörter', build: () => buildDifficult(8) },
  listening: { title: 'Hörtraining', build: () => buildListening(12) },
  active: { title: 'Aktiver Wortschatz', build: () => buildActive(12) },
  mixed: { title: 'Gemischtes Training', build: () => buildMixed(15) },
  custom: { title: 'Eigene Vokabeln', build: () => buildCustom() },
};

export function startPractice(mode) {
  const m = PRACTICE_MODES[mode];
  const items = m.build();
  if (!items.length) {
    toast('Dafür gibt es gerade keine passenden Wörter.', { icon: 'info' });
    return;
  }
  startSession({ kind: 'practice', title: m.title, items, allowKnown: mode === 'custom' });
}

function levelBars(pass) {
  const highestPass = Math.max(-1, ...LEVELS.map((L, i) => (pass[L] === true ? i : -1)));
  return h(
    'div',
    { class: 'placement-bars' },
    LEVELS.map((L, i) => {
      const v = pass[L] ?? (i < highestPass ? 'implied' : undefined);
      const state = v === true || v === 'implied' ? 'is-pass' : v === false ? 'is-fail' : 'is-open';
      const text = v === true ? 'sicher' : v === 'implied' ? 'sicher (abgeleitet)' : v === false ? 'noch Lücken' : 'nicht getestet';
      return h('div', { class: `pl-bar ${state}` }, h('span', { class: `lvl-chip lvl-${L.toLowerCase()}` }, L), h('span', null, text));
    }),
  );
}

/** Words answered wrongly in sections the learner skips are queued for relearning. */
function bookTests(tested, startIdx) {
  applyTested(tested);
  const path = getPath();
  const skipped = path.sections.slice(0, startIdx).flatMap((s) => s.words);
  const skippedSet = new Set(skipped);
  for (const [id, ok] of tested) if (!ok && skippedSet.has(id)) markForRelearn(id);
  assumeKnown(skipped.filter((id) => !tested.has(id)));
}

export function startPlacement({ onDone } = {}) {
  const pl = createPlacement();
  startSession({
    kind: 'placement',
    title: 'Einstufungstest',
    items: pl.first(),
    requeue: false,
    estimate: 20,
    onAnswer: (item, res) => pl.record(item, res.correct),
    nextItems: () => pl.next(),
    onFinish: () => {
      const r = pl.result();
      const s = store.state;
      bookTests(r.tested, r.start);
      s.path.skipTo = Math.max(s.path.skipTo || 0, r.start);
      s.profile.placement = { level: LEVELS[r.start], start: r.start, date: Date.now(), acc: r.acc, pass: r.pass };
      store.save();
      const L = LEVELS[r.start];
      const subtitle = r.allPassed
        ? 'Beeindruckend – du warst auf allen Stufen sicher. Wir starten bei C2 für den letzten Schliff.'
        : r.start === 0
          ? 'Wir starten bei B1 und bauen von dort zügig auf. Bekannte Wörter überspringst du mit „Kenne ich schon“.'
          : `Du startest im Abschnitt ${L}. Die Wörter darunter gelten als bekannt und kommen nur selten in Wiederholungen vor.`;
      return { title: `Dein Startniveau: ${L}`, subtitle, body: levelBars(r.pass), cta: 'Zum Lernpfad' };
    },
    onClose: () => onDone?.(),
  });
}

export function startJump(sectionIdx) {
  const path = getPath();
  const target = path.sections[sectionIdx];
  const tested = new Map();
  startSession({
    kind: 'jump',
    title: `Sprung zu ${target.level}`,
    items: buildJump(sectionIdx),
    requeue: false,
    passMark: 0.8,
    onAnswer: (item, res) => tested.set(item.id, !!res.correct),
    onFinish: (sum) => {
      if (!sum.passed) return { subtitle: `Für den Sprung brauchst du ${pct(0.8)}. Du kannst es jederzeit erneut versuchen oder den Abschnitt regulär lernen.` };
      bookTests(tested, sectionIdx);
      store.state.path.skipTo = Math.max(store.state.path.skipTo || 0, sectionIdx);
      store.save();
      return { title: `Willkommen in ${target.level}!`, subtitle: `Der Abschnitt „${target.title}“ ist jetzt freigeschaltet.` };
    },
    retry: () => startJump(sectionIdx),
  });
}
