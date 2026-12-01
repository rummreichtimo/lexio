// Applies answers to the learner model: SRS cards, mistakes, known words, placement.
import { store } from './store.js';
import { schedule, knownCard, isLearned } from './srs.js';
import { DAY } from './util.js';
import { getWord } from './vocab.js';

/** Which skill an exercise trains: p = passive (meaning), a = active (production). */
export const SKILL = {
  mc_en_de: 'p',
  def_mc: 'p',
  listen_mc: 'p',
  synonym: 'p',
  antonym: 'p',
  type_en_de: 'p',
  match: 'p',
  def_match: 'p',
  mc_de_en: 'a',
  cloze_mc: 'a',
  cloze_type: 'a',
  type_de_en: 'a',
  listen_type: 'a',
};

const WEAK_PRODUCTION = new Set(['mc_de_en', 'cloze_mc']);
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export function progressOf(id) {
  return store.state.words[id] || null;
}

function ensure(id) {
  return (store.state.words[id] ||= { intro: 0, known: 0, ok: 0, bad: 0 });
}

export function markIntroduced(id) {
  const p = ensure(id);
  if (!p.intro) {
    p.intro = Date.now();
    store.save();
    return true;
  }
  return false;
}

export function gradeFor(type, res) {
  if (!res.correct) return 0;
  if (res.typo || res.close) return 1;
  if (WEAK_PRODUCTION.has(type)) return 1;
  return 2;
}

function setVerifiedKnown(p, now) {
  p.known = 2;
  p.intro ||= now;
  p.p = knownCard(rand(30, 50), now);
  p.a = knownCard(rand(20, 35), now);
}

/** Record one answered exercise. `res.graded` may list several words (matching tasks). */
export function applyResult(item, res) {
  const s = store.state;
  const now = Date.now();
  const graded = res.graded || (item.id ? [{ id: item.id, grade: gradeFor(item.type, res) }] : []);

  for (const g of graded) {
    if (!getWord(g.id)) continue;
    const p = ensure(g.id);
    const skill = g.skill || SKILL[item.type];
    if (!item.noSrs && skill) {
      p[skill] = schedule(p[skill], g.grade, now);
      if (skill === 'a' && g.grade > 0) {
        // Producing a word implies recognising it.
        if (!p.p) p.p = { ...p.a };
        else if (p.p.due < now + p.a.ivl * DAY * 0.8 && p.p.ivl < p.a.ivl) {
          p.p = { ...p.p, ivl: p.a.ivl, due: now + p.a.ivl * DAY * 0.8 };
        }
      }
    }
    if (g.grade > 0) {
      p.ok = (p.ok || 0) + 1;
      if (p.wrongOpen) {
        p.fix = (p.fix || 0) + 1;
        if (p.fix >= 2) {
          p.wrongOpen = false;
          p.fix = 0;
          s.counters.fixed += 1;
        }
      }
      if (item.verify) setVerifiedKnown(p, now);
    } else {
      p.bad = (p.bad || 0) + 1;
      p.wrongOpen = true;
      p.fix = 0;
      p.lastWrong = now;
      if (item.verify) {
        p.known = 0;
        p.intro ||= now;
      }
    }
    p.seen = now;
  }

  if (!item.noSrs) s.skill = s.skill * 0.92 + (res.correct ? 0.08 : 0);
  store.save();
}

/** "Kenne ich schon" during an introduction: verified later in the same lesson. */
export function claimKnown(id) {
  const p = ensure(id);
  p.known = 1;
  store.save();
}

/** Mark a word as known from the library: asked rarely from now on. */
export function markKnownManually(id) {
  const p = ensure(id);
  setVerifiedKnown(p, Date.now());
  store.save();
}

export function resetWord(id) {
  delete store.state.words[id];
  store.save();
}

/** Words of skipped sections that were never practised: assumed known, spread over months. */
export function assumeKnown(ids) {
  const now = Date.now();
  let n = 0;
  for (const id of ids) {
    const p = store.state.words[id];
    if (isLearned(p)) continue;
    const q = ensure(id);
    q.known = 1;
    q.p = knownCard(rand(30, 120), now);
    q.a = knownCard(rand(45, 160), now);
    n += 1;
  }
  return n;
}

/** Store placement / jump-test answers: correct ones become verified-known. */
export function applyTested(tested) {
  const now = Date.now();
  for (const [id, ok] of tested) {
    if (!ok) continue;
    const p = ensure(id);
    if (p.intro && p.ok > 0) continue;
    p.known = 2;
    p.intro ||= now;
    p.ok = (p.ok || 0) + 1;
    p.p = knownCard(rand(25, 40), now);
    p.a = knownCard(rand(10, 20), now);
  }
}

/** A word missed in a test of a skipped section: due now and listed under mistakes. */
export function markForRelearn(id) {
  const now = Date.now();
  const p = ensure(id);
  if (p.ok > 0) return;
  p.intro ||= now;
  p.known = 0;
  p.wrongOpen = true;
  p.lastWrong = now;
  p.p = { due: now, ivl: 0, ease: 2.3, reps: 0, lapses: 0, last: 0 };
}

export function learnedCount() {
  const ws = store.state.words;
  let n = 0;
  for (const id in ws) if (ws[id].ok > 0) n += 1;
  return n;
}

/** Passive = reliably recognised, active = reliably produced (both from real answers). */
export function vocabularySize() {
  const ws = store.state.words;
  let passive = 0;
  let active = 0;
  let assumed = 0;
  for (const id in ws) {
    const p = ws[id];
    if (p.known === 1 && !(p.ok > 0)) {
      assumed += 1;
      continue;
    }
    if (!(p.ok > 0)) continue;
    if (p.p && p.p.ivl >= 1) passive += 1;
    if (p.a && p.a.ivl >= 1) active += 1;
  }
  return { passive, active, assumed };
}
