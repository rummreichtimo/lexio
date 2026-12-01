// Spaced repetition: an SM-2 variant with learning steps.
// Every word keeps two independent cards:
//   p = passive (recognise the meaning), a = active (produce the English word).
import { DAY, HOUR, MIN } from './util.js';

/** Grades: 0 = wrong, 1 = hard (typo, weak exercise), 2 = good, 3 = easy */
export function newCard() {
  return { due: 0, ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: 0 };
}

export function schedule(card, grade, now = Date.now()) {
  const c = card ? { ...card } : newCard();
  const recent = c.last && now - c.last < 3 * HOUR;

  if (grade <= 0) {
    if (c.reps > 0 || c.ivl >= 1) c.lapses += 1;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.reps = 0;
    c.ivl = 0;
    c.due = now + 10 * MIN; // relearn soon
  } else if (recent && c.reps > 0) {
    // Already answered correctly in this sitting: confirm, but don't inflate the interval.
    if (grade >= 2 && c.ivl < 1) {
      c.ivl = 1;
      c.due = now + DAY;
    }
  } else {
    const elapsed = c.last ? (now - c.last) / DAY : 0;
    let ivl;
    if (c.reps === 0) ivl = grade === 1 ? 0.5 : grade === 2 ? 1 : 3;
    else if (c.reps === 1) ivl = grade === 1 ? 2 : grade === 2 ? 3 : 6;
    else {
      // Reviews done late still count: credit part of the extra time.
      const base = Math.max(c.ivl, Math.min(elapsed, c.ivl * 2));
      ivl = base * (grade === 1 ? 1.2 : grade === 2 ? c.ease : c.ease * 1.3);
    }
    if (grade === 1) c.ease = Math.max(1.3, c.ease - 0.15);
    if (grade === 3) c.ease = Math.min(3.2, c.ease + 0.15);
    ivl = Math.min(365, ivl * (0.95 + Math.random() * 0.1)); // fuzz avoids review clumps
    c.ivl = ivl;
    c.reps += 1;
    c.due = now + ivl * DAY;
  }
  c.last = now;
  return compact(c);
}

/** Round values so saved progress stays small. */
function compact(c) {
  c.ivl = Math.round(c.ivl * 1000) / 1000;
  c.ease = Math.round(c.ease * 100) / 100;
  c.due = Math.round(c.due);
  return c;
}

/** Card for words the learner already knows: long interval, asked rarely. */
export function knownCard(days, now = Date.now()) {
  return compact({ due: now + days * DAY, ivl: days, ease: 2.6, reps: 3, lapses: 0, last: now });
}

export function isLearned(wp) {
  return !!wp && (wp.intro > 0 || wp.known > 0);
}

/** Which skill is due (most overdue relative to its interval), or null. */
export function dueSkill(wp, now = Date.now()) {
  if (!isLearned(wp)) return null;
  const score = (c) => (now - c.due) / (Math.max(c.ivl, 0.1) * DAY);
  let best = null;
  let bestScore = -Infinity;
  if (wp.p && wp.p.due <= now) {
    best = 'p';
    bestScore = score(wp.p);
  }
  if (wp.a) {
    if (wp.a.due <= now && score(wp.a) > bestScore) best = 'a';
  } else if (wp.intro && wp.p && wp.p.reps > 0) {
    // Introduced and recognised, but never produced yet: active practice is due.
    best = best || 'a';
  }
  return best;
}

export function overdueScore(wp, now = Date.now()) {
  const sk = dueSkill(wp, now);
  if (!sk) return -1;
  const c = wp[sk];
  if (!c) return 1;
  return (now - c.due) / (Math.max(c.ivl, 0.1) * DAY) + (wp.ok > 0 ? 0.5 : 0) + (wp.wrongOpen ? 1 : 0);
}

export const STAGES = [
  { id: 'new', label: 'Neu' },
  { id: 'learning', label: 'Am Lernen' },
  { id: 'familiar', label: 'Vertraut' },
  { id: 'strong', label: 'Gefestigt' },
  { id: 'mastered', label: 'Gemeistert' },
];

/** 0..4 index into STAGES, based on the weaker of both skills. */
export function stageIndex(wp) {
  if (!isLearned(wp)) return 0;
  const p = wp.p?.ivl ?? 0;
  const a = wp.a?.ivl ?? 0;
  const s = Math.min(p, a);
  const stage = s < 3 ? 1 : s < 14 ? 2 : s < 45 ? 3 : 4;
  // Words only assumed known (placement/jump) haven't been proven yet: cap their stage.
  if (wp.known === 1 && !(wp.ok > 0)) return Math.min(stage, 2);
  return stage;
}

export function isDifficult(wp) {
  if (!wp || !isLearned(wp)) return false;
  const lapses = (wp.p?.lapses || 0) + (wp.a?.lapses || 0);
  const ease = Math.min(wp.p?.ease ?? 2.5, wp.a?.ease ?? 2.5);
  return wp.wrongOpen || lapses >= 2 || ease < 2.05 || (wp.bad >= 2 && wp.bad >= wp.ok);
}

export function difficultyScore(wp) {
  if (!wp) return 0;
  const lapses = (wp.p?.lapses || 0) + (wp.a?.lapses || 0);
  const ease = Math.min(wp.p?.ease ?? 2.5, wp.a?.ease ?? 2.5);
  return lapses * 2 + (2.5 - ease) * 4 + (wp.bad || 0) / ((wp.ok || 0) + 1) + (wp.wrongOpen ? 2 : 0);
}

export function nextDue(wp) {
  if (!isLearned(wp)) return null;
  const ds = [wp.p?.due, wp.a?.due].filter(Boolean);
  return ds.length ? Math.min(...ds) : null;
}
