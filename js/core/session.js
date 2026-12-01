// Builds exercise queues for lessons, reviews, tests and the placement test.
import { store } from './store.js';
import { vocab, getWord, isPhrase, LEVELS, customWords } from './vocab.js';
import { dueSkill, overdueScore, isLearned, difficultyScore, isDifficult, nextDue } from './srs.js';
import { hasEnglishVoice, stt } from './speech.js';
import { shuffle, sample, pick, clamp, weighted, DAY } from './util.js';
import { SKILL } from './learning.js';
import { getPath } from './path.js';

function feats() {
  const s = store.state.settings;
  // Listening exercises only make sense with a real English voice.
  return { listen: s.listening && hasEnglishVoice(), speak: s.speaking && stt.supported };
}

/** Adaptive difficulty tier 0..2 from the rolling accuracy. */
export function tier(bias = 0) {
  const k = store.state.skill ?? 0.75;
  return clamp((k < 0.62 ? 0 : k < 0.84 ? 1 : 2) + bias, 0, 2);
}

function dirWeights() {
  const d = store.state.settings.direction;
  if (d === 'en-de') return [1.7, 0.6];
  if (d === 'de-en') return [0.6, 1.7];
  return [1, 1];
}

export function recogType(w, t = 1) {
  const f = feats();
  const [ed] = dirWeights();
  return (
    weighted([
      ['mc_en_de', 4 * ed],
      ['def_mc', w.def ? 2 : 0],
      ['listen_mc', f.listen ? 1.5 : 0],
      ['synonym', w.syn.length ? 1.3 : 0],
      ['antonym', w.ant.length ? 0.8 : 0],
      ['type_en_de', t >= 2 && !isPhrase(w) ? 2 * ed : 0],
    ]) || 'mc_en_de'
  );
}

export function prodType(w, t = 1) {
  const f = feats();
  const [ed, de] = dirWeights();
  const ph = isPhrase(w);
  const cz = w.cloze ? 1 : 0;
  let pairs;
  if (t <= 0) {
    pairs = [['mc_de_en', 3 * de], ['cloze_mc', 3 * cz], ['type_de_en', ph ? 0 : 1 * de], ['type_en_de', ph ? 0 : 0.8 * ed]];
  } else if (t === 1) {
    pairs = [
      ['type_de_en', (ph ? 0.4 : 3) * de],
      ['cloze_type', 3 * cz],
      ['cloze_mc', (ph ? 2.2 : 0.8) * cz],
      ['type_en_de', (ph ? 0.4 : 1.4) * ed],
      ['listen_type', f.listen && !ph ? 1 : 0],
      ['mc_de_en', ph ? 1.6 : 0.3],
    ];
  } else {
    pairs = [
      ['type_de_en', (ph ? 1 : 3) * de],
      ['cloze_type', 3.5 * cz],
      ['type_en_de', (ph ? 0.6 : 1.5) * ed],
      ['listen_type', f.listen && !ph ? 1.4 : 0],
      ['cloze_mc', ph ? 1 : 0],
    ];
  }
  return weighted(pairs) || 'mc_de_en';
}

const item = (type, w, extra = {}) => ({ type, id: w.id, skill: SKILL[type], ...extra });

/** Shuffle while avoiding the same word twice in a row. */
function spread(items) {
  const a = shuffle(items);
  for (let i = 1; i < a.length; i++) {
    if (a[i].id && a[i].id === a[i - 1].id) {
      const j = a.findIndex((x, k) => k > i && x.id !== a[i].id && x.id !== a[i - 1].id);
      if (j > 0) [a[i], a[j]] = [a[j], a[i]];
    }
  }
  return a;
}

export function learnedWords(filter = () => true) {
  const ws = store.state.words;
  return vocab.all.filter((w) => isLearned(ws[w.id]) && filter(w, ws[w.id]));
}

function reviewCandidates(exclude, n) {
  const ws = store.state.words;
  const now = Date.now();
  const pool = learnedWords((w, p) => !exclude.has(w.id) && p.ok > 0);
  const due = pool
    .map((w) => [w, overdueScore(ws[w.id], now)])
    .filter(([, s]) => s >= 0)
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w);
  if (due.length >= n) return due.slice(0, n);
  const rest = shuffle(pool.filter((w) => !due.includes(w)))
    .sort((a, b) => difficultyScore(ws[b.id]) - difficultyScore(ws[a.id]))
    .slice(0, n * 3);
  return [...due, ...sample(rest, n - due.length)];
}

/** A path lesson: introduce new words, check recognition, then active recall. */
export function buildLesson(node, { profi = false } = {}) {
  const ws = store.state.words;
  const words = node.words.map(getWord).filter(Boolean);
  const t = tier(node.li >= 3 ? 1 : 0);
  const f = feats();

  if (profi) {
    const items = spread(words.map((w) => item(prodType(w, 2), w, { profi: true })));
    const defs = words.filter((w) => w.def);
    if (defs.length >= 3) items.splice(2, 0, { type: 'def_match', ids: sample(defs, 4).map((w) => w.id) });
    return items;
  }

  const fresh = [];
  const seen = [];
  const known = [];
  for (const w of words) {
    const p = ws[w.id];
    if (p?.intro) seen.push(w);
    else if (p?.known) known.push(w);
    else fresh.push(w);
  }

  const items = [];
  // 1) Introduction in small groups: show the word, then recognise it right away.
  const groups = [];
  for (let i = 0; i < fresh.length; i += 2) groups.push(fresh.slice(i, i + 2));
  if (groups.length > 1 && groups[groups.length - 1].length === 1) groups[groups.length - 2].push(groups.pop()[0]);
  let prev = [];
  for (const g of groups) {
    for (const w of g) {
      items.push({ type: 'intro', id: w.id });
      items.push(item(recogType(w, 0), w, { fresh: true }));
    }
    if (prev.length) items.push({ type: 'match', ids: shuffle([...prev, ...g]).slice(0, 5).map((w) => w.id) });
    prev = g;
  }

  // 2) Practice: active recall of the new words, plus words from earlier lessons.
  const practice = [];
  for (const w of fresh) practice.push(item(prodType(w, t), w, { fresh: true }));
  for (const w of seen) {
    const sk = dueSkill(ws[w.id]) || (Math.random() < 0.6 ? 'a' : 'p');
    practice.push(item(sk === 'a' ? prodType(w, t) : recogType(w, t), w));
  }
  for (const w of known) practice.push(item(prodType(w, Math.max(1, t)), w, { verify: true }));
  const defPool = [...fresh, ...seen].filter((w) => w.def);
  if (defPool.length >= 3 && Math.random() < 0.65) {
    practice.push({ type: 'def_match', ids: sample(defPool, Math.min(4, defPool.length)).map((w) => w.id) });
  }
  const exclude = new Set(words.map((w) => w.id));
  for (const w of reviewCandidates(exclude, fresh.length ? 3 : 2)) {
    const sk = dueSkill(ws[w.id]) || 'a';
    practice.push(item(sk === 'a' ? prodType(w, t) : recogType(w, t), w, { review: true }));
  }
  if (f.speak && fresh.length && Math.random() < 0.6) practice.push({ type: 'speak', id: pick(fresh).id });

  if (!fresh.length && words.length >= 3) items.push({ type: 'match', ids: sample(words, 5).map((w) => w.id) });
  items.push(...spread(practice));
  return items;
}

/** Practice a set of words, weighting due and difficult ones. */
export function buildPractice(words, { count = 12, t = tier(), focus = null, match = true } = {}) {
  const ws = store.state.words;
  const now = Date.now();
  const scored = words
    .map((w) => {
      const p = ws[w.id];
      let s = Math.random();
      if (!isLearned(p)) s += 0.3;
      else {
        const o = overdueScore(p, now);
        if (o >= 0) s += 2 + Math.min(o, 3);
        s += difficultyScore(p) * 0.6;
      }
      return [w, s];
    })
    .sort((a, b) => b[1] - a[1]);
  const chosen = scored.slice(0, count).map(([w]) => w);
  const items = chosen.map((w) => {
    const sk = focus || dueSkill(ws[w.id], now) || (Math.random() < 0.55 ? 'a' : 'p');
    return item(sk === 'a' ? prodType(w, t) : recogType(w, t), w);
  });
  const out = spread(items);
  if (match && chosen.length >= 4) out.splice(Math.min(3, out.length), 0, { type: 'match', ids: sample(chosen, 5).map((w) => w.id) });
  return out;
}

export function buildNodeReview(node) {
  return buildPractice(node.words.map(getWord).filter(Boolean), { count: 12 });
}

/** Tests favour production and the learner's weakest words. */
export function buildTest(words, count, { mcHeavy = false } = {}) {
  const ws = store.state.words;
  const f = feats();
  const weakFirst = shuffle(words).sort((a, b) => difficultyScore(ws[b.id]) - difficultyScore(ws[a.id]));
  const half = Math.ceil(count / 2);
  const chosen = [...weakFirst.slice(0, half), ...sample(weakFirst.slice(half), count - half)];
  return spread(
    chosen.map((w) => {
      const ph = isPhrase(w);
      const cz = w.cloze ? 1 : 0;
      const type = mcHeavy
        ? weighted([
            ['mc_en_de', 3], ['mc_de_en', 2], ['def_mc', w.def ? 2 : 0], ['cloze_mc', 2 * cz],
            ['type_de_en', ph ? 0 : 1.5], ['synonym', w.syn.length ? 1 : 0],
          ])
        : weighted([
            ['type_de_en', ph ? 0.5 : 3], ['cloze_type', 3 * cz], ['type_en_de', ph ? 0.5 : 2],
            ['def_mc', w.def ? 1.5 : 0], ['synonym', w.syn.length ? 1 : 0], ['antonym', w.ant.length ? 0.6 : 0],
            ['listen_type', f.listen && !ph ? 1 : 0], ['mc_de_en', ph ? 2 : 0.6], ['cloze_mc', ph ? 2 * cz : 0],
          ]);
      return item(type || 'mc_de_en', w, { test: true });
    }),
  );
}

// ---------- Review area ----------

export function dueList(now = Date.now()) {
  const ws = store.state.words;
  const out = [];
  for (const id in ws) {
    const w = getWord(id);
    if (!w) continue;
    const s = overdueScore(ws[id], now);
    if (s >= 0) out.push([w, s]);
  }
  return out.sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

export function buildDueReview(limit = 15) {
  const ws = store.state.words;
  const t = tier();
  return spread(
    dueList().slice(0, limit).map((w) => {
      const sk = dueSkill(ws[w.id]) || 'p';
      return item(sk === 'a' ? prodType(w, t) : recogType(w, t), w, { review: true });
    }),
  );
}

/** Due counts for the next `days` days (index 0 = today incl. overdue). */
export function forecast(days = 7) {
  const ws = store.state.words;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const counts = Array(days).fill(0);
  const now = Date.now();
  for (const id in ws) {
    if (!getWord(id)) continue;
    if (dueSkill(ws[id], now)) {
      counts[0] += 1;
      continue;
    }
    const d = nextDue(ws[id]);
    if (d == null) continue;
    const idx = Math.max(0, Math.floor((d - start.getTime()) / DAY));
    if (idx < days) counts[idx] += 1;
  }
  return counts;
}

export function mistakeWords() {
  const ws = store.state.words;
  return vocab.all.filter((w) => ws[w.id]?.wrongOpen).sort((a, b) => (ws[b.id].lastWrong || 0) - (ws[a.id].lastWrong || 0));
}

export function buildMistakes(limit = 10) {
  const words = mistakeWords().slice(0, limit);
  const t = Math.max(1, tier());
  const first = shuffle(words.map((w) => item(recogType(w, 0), w, { review: true })));
  const second = spread(words.map((w) => item(prodType(w, t), w, { review: true })));
  return [...first, ...second];
}

export function difficultWords() {
  const ws = store.state.words;
  return learnedWords((w, p) => isDifficult(p)).sort((a, b) => difficultyScore(ws[b.id]) - difficultyScore(ws[a.id]));
}

export function buildDifficult(limit = 8) {
  const words = difficultWords().slice(0, limit);
  const items = [];
  for (const w of words) {
    items.push(item(recogType(w, 1), w, { review: true }));
    items.push(item(prodType(w, tier()), w, { review: true }));
  }
  return spread(items);
}

export function buildListening(limit = 12) {
  const pool = learnedWords();
  if (pool.length < 4) return [];
  return sample(pool, limit).map((w) =>
    item(isPhrase(w) || Math.random() < 0.45 ? 'listen_mc' : 'listen_type', w, { review: true }),
  );
}

export function buildActive(limit = 12) {
  const ws = store.state.words;
  const pool = learnedWords((w, p) => p.ok > 0).sort((a, b) => (ws[a.id].a?.ivl ?? 0) - (ws[b.id].a?.ivl ?? 0));
  const t = Math.max(1, tier());
  return spread(pool.slice(0, limit).map((w) => item(prodType(w, t), w, { review: true })));
}

export function buildMixed(limit = 15) {
  return buildPractice(learnedWords(), { count: limit });
}

export function buildCustom() {
  const ws = store.state.words;
  const all = customWords();
  const fresh = all.filter((w) => !isLearned(ws[w.id])).slice(0, 6);
  const items = [];
  for (const w of fresh) {
    items.push({ type: 'intro', id: w.id });
    items.push(item('mc_en_de', w, { fresh: true }));
  }
  const practice = fresh.map((w) => item(prodType(w, tier()), w, { fresh: true }));
  const seen = all.filter((w) => isLearned(ws[w.id]));
  if (seen.length) practice.push(...buildPractice(seen, { count: fresh.length ? 6 : 12, match: false }));
  return [...items, ...spread(practice)];
}

// ---------- Placement & jump tests ----------

export function createPlacement() {
  const results = { B1: [], B2: [], C1: [], C2: [] };
  const blocks = { B1: 0, B2: 0, C1: 0, C2: 0 };
  const pass = {};
  const asked = new Set();
  const tested = new Map();
  let cur = 1; // start at B2

  const block = (lvl) => {
    const pool = vocab.byLevel[lvl].filter((w) => !asked.has(w.id));
    const ws = sample(pool, 5);
    ws.forEach((w) => asked.add(w.id));
    blocks[lvl] += 1;
    return ws.map((w, i) => {
      let type = 'mc_en_de';
      if (i % 3 === 1 && w.def) type = 'def_mc';
      if (i % 3 === 2) type = isPhrase(w) ? (w.cloze ? 'cloze_mc' : 'mc_de_en') : 'type_de_en';
      return { type, id: w.id, skill: null, noSrs: true, placement: lvl, hint: true };
    });
  };

  return {
    first: () => block(LEVELS[cur]),
    record(it, correct) {
      results[it.placement].push(!!correct);
      tested.set(it.id, !!correct);
    },
    next() {
      const L = LEVELS[cur];
      const r = results[L];
      const last = r.slice(-5);
      const acc = last.filter(Boolean).length / Math.max(1, last.length);
      const all = r.filter(Boolean).length / Math.max(1, r.length);
      let decided;
      if (acc >= 0.8) decided = true;
      else if (acc <= 0.4) decided = false;
      else if (blocks[L] >= 2) decided = all >= 0.7;
      else return block(L);
      pass[L] = decided;
      const nextIdx = decided ? cur + 1 : cur - 1;
      if (nextIdx < 0 || nextIdx > 3 || pass[LEVELS[nextIdx]] !== undefined) return null;
      cur = nextIdx;
      return block(LEVELS[cur]);
    },
    result() {
      let start = 0;
      LEVELS.forEach((L, i) => {
        if (pass[L] === true) start = Math.max(start, i + 1);
      });
      const answered = Object.values(results).flat();
      return {
        start: Math.min(3, start),
        allPassed: start >= 4,
        pass,
        results,
        tested,
        acc: answered.filter(Boolean).length / Math.max(1, answered.length),
      };
    },
  };
}

/** Jump ahead to a section: test the previous section (plus a few earlier words). */
export function buildJump(targetSection) {
  const path = getPath();
  const prev = path.sections[targetSection - 1];
  const earlier = path.sections.slice(0, targetSection - 1).flatMap((s) => s.words);
  const words = [...sample(prev.words, earlier.length ? 15 : 20), ...sample(earlier, earlier.length ? 5 : 0)]
    .map(getWord)
    .filter(Boolean);
  return buildTest(words, words.length, { mcHeavy: true });
}

export function buildPlacementWordsSample(level, n) {
  return sample(vocab.byLevel[level], n);
}
