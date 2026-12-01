// XP, levels, streaks, daily goal, daily quests and achievements.
import { store, dayLog } from './store.js';
import { todayKey, dayDiff, addDays, mulberry32, hashStr, shuffle, pick } from './util.js';
import { learnedCount, vocabularySize } from './learning.js';
import { getPath } from './path.js';

// ---------- Levels ----------
export function levelInfo(xp = store.state.xp) {
  let level = 1;
  let floor = 0;
  let need = 60;
  while (xp >= floor + need) {
    floor += need;
    level += 1;
    need = 60 + (level - 1) * 30;
  }
  return { level, into: xp - floor, need, pct: (xp - floor) / need };
}

// ---------- Streak & goal ----------
export function streakNow() {
  const s = store.state.streak;
  if (!s.last) return 0;
  return dayDiff(s.last, todayKey()) <= 1 ? s.current : 0;
}

export const practicedToday = () => store.state.streak.last === todayKey();
export const todayXp = () => store.state.days[todayKey()]?.xp || 0;
export const dailyGoal = () => store.state.settings.dailyGoal;

// ---------- Quests ----------
const QUESTS = {
  xp: { icon: 'bolt', text: (n) => `Sammle ${n} XP` },
  lessons: { icon: 'star', text: (n) => (n === 1 ? 'Schließe eine Lektion ab' : `Schließe ${n} Lektionen ab`) },
  reviewed: { icon: 'repeat', text: (n) => `Wiederhole ${n} bereits gelernte Wörter richtig` },
  combo: { icon: 'flame', text: (n) => `Schaffe ${n} richtige Antworten in Folge` },
  perfect: { icon: 'target', text: () => 'Beende eine Session ohne Fehler' },
  newWords: { icon: 'sparkle', text: (n) => `Lerne ${n} neue Wörter` },
  listening: { icon: 'ear', text: (n) => `Löse ${n} Hörübungen richtig` },
  typed: { icon: 'keyboard', text: (n) => `Tippe ${n} Vokabeln richtig ein` },
};

export function questText(q) {
  return QUESTS[q.id].text(q.target);
}
export const questIcon = (q) => QUESTS[q.id].icon;

export function ensureQuests() {
  const s = store.state;
  const today = todayKey();
  if (s.quests.date === today && s.quests.list.length) return s.quests.list;
  const rnd = mulberry32(hashStr(today + (s.createdAt || '')));
  const goal = s.settings.dailyGoal;
  const hasLearned = learnedCount() >= 10;
  const pool = [
    { id: 'lessons', target: pick([1, 2, 2, 3], rnd) },
    { id: 'combo', target: pick([8, 10, 12], rnd) },
    { id: 'perfect', target: 1 },
    { id: 'newWords', target: pick([6, 12], rnd) },
    { id: 'typed', target: pick([10, 15], rnd) },
  ];
  if (hasLearned) pool.push({ id: 'reviewed', target: pick([10, 15, 20], rnd) });
  if (s.settings.listening) pool.push({ id: 'listening', target: pick([5, 8], rnd) });
  const chosen = [{ id: 'xp', target: Math.max(15, Math.round((goal * 1.5) / 5) * 5) }, ...shuffle(pool, rnd).slice(0, 2)];
  s.quests = { date: today, list: chosen.map((q) => ({ ...q, progress: 0, done: false })) };
  store.save();
  return s.quests.list;
}

function questUpdate(updates) {
  const list = ensureQuests();
  const completed = [];
  for (const q of list) {
    if (q.done || !(q.id in updates)) continue;
    const u = updates[q.id];
    q.progress = q.id === 'combo' ? Math.max(q.progress, u) : q.progress + u;
    if (q.progress >= q.target) {
      q.progress = q.target;
      q.done = true;
      completed.push(q);
    }
  }
  return completed;
}

// ---------- Achievements ----------
const c = () => store.state.counters;
const pathDone = (kind) => Object.keys(store.state.path.done).filter((id) => getPath().byId.get(id)?.kind === kind).length;

export const ACHIEVEMENTS = [
  { id: 'first', title: 'Erster Schritt', desc: 'Schließe deine erste Lektion ab.', icon: 'star', color: 'green', goal: 1, value: () => c().lessons },
  { id: 'placement', title: 'Standort bestimmt', desc: 'Mache den Einstufungstest.', icon: 'target', color: 'blue', goal: 1, value: () => (store.state.profile.placement ? 1 : 0) },
  { id: 'lessons10', title: 'In Fahrt', desc: 'Schließe 10 Lektionen ab.', icon: 'star', color: 'green', goal: 10, value: () => c().lessons },
  { id: 'lessons50', title: 'Ausdauernd', desc: 'Schließe 50 Lektionen ab.', icon: 'star', color: 'blue', goal: 50, value: () => c().lessons },
  { id: 'lessons200', title: 'Unermüdlich', desc: 'Schließe 200 Lektionen ab.', icon: 'star', color: 'indigo', goal: 200, value: () => c().lessons },
  { id: 'words50', title: 'Wortsammler', desc: 'Lerne 50 Wörter.', icon: 'book', color: 'green', goal: 50, value: learnedCount },
  { id: 'words250', title: 'Wortschatz wächst', desc: 'Lerne 250 Wörter.', icon: 'book', color: 'blue', goal: 250, value: learnedCount },
  { id: 'words1000', title: 'Belesen', desc: 'Lerne 1.000 Wörter.', icon: 'book', color: 'indigo', goal: 1000, value: learnedCount },
  { id: 'words2000', title: 'Wandelndes Lexikon', desc: 'Lerne 2.000 Wörter.', icon: 'book', color: 'orange', goal: 2000, value: learnedCount },
  { id: 'active200', title: 'Aktiv im Ausdruck', desc: 'Bringe 200 Wörter in deinen aktiven Wortschatz.', icon: 'pen', color: 'indigo', goal: 200, value: () => vocabularySize().active },
  { id: 'streak3', title: 'Funke', desc: 'Lerne 3 Tage in Folge.', icon: 'flame', color: 'orange', goal: 3, value: () => store.state.streak.best },
  { id: 'streak7', title: 'Wochenserie', desc: 'Lerne 7 Tage in Folge.', icon: 'flame', color: 'orange', goal: 7, value: () => store.state.streak.best },
  { id: 'streak30', title: 'Monatsserie', desc: 'Lerne 30 Tage in Folge.', icon: 'flame', color: 'red', goal: 30, value: () => store.state.streak.best },
  { id: 'streak100', title: 'Hundert Tage', desc: 'Lerne 100 Tage in Folge.', icon: 'flame', color: 'red', goal: 100, value: () => store.state.streak.best },
  { id: 'goal7', title: 'Zielstrebig', desc: 'Erreiche dein Tagesziel 7 Tage in Folge.', icon: 'target', color: 'green', goal: 7, value: () => c().goalBest },
  { id: 'perfect10', title: 'Fehlerfrei', desc: 'Beende 10 Sessions ohne einen Fehler.', icon: 'check', color: 'green', goal: 10, value: () => c().perfect },
  { id: 'combo20', title: 'Im Flow', desc: 'Beantworte 20 Aufgaben in Folge richtig.', icon: 'bolt', color: 'yellow', goal: 20, value: () => c().maxCombo },
  { id: 'fixed50', title: 'Fehlerjäger', desc: 'Korrigiere 50 frühere Fehler dauerhaft.', icon: 'repeat', color: 'blue', goal: 50, value: () => c().fixed },
  { id: 'reviewed500', title: 'Wiederholungsprofi', desc: 'Wiederhole 500 gelernte Wörter richtig.', icon: 'repeat', color: 'indigo', goal: 500, value: () => c().reviewed },
  { id: 'listen100', title: 'Gutes Gehör', desc: 'Löse 100 Hörübungen richtig.', icon: 'ear', color: 'teal', goal: 100, value: () => c().listening },
  { id: 'speak25', title: 'Klare Aussprache', desc: 'Sprich 25 Wörter erkennbar aus.', icon: 'mic', color: 'teal', goal: 25, value: () => c().speaking },
  { id: 'test1', title: 'Geprüft', desc: 'Bestehe eine Zwischenprüfung.', icon: 'flag', color: 'blue', goal: 1, value: () => pathDone('test') },
  { id: 'test10', title: 'Prüfungsstark', desc: 'Bestehe 10 Zwischenprüfungen.', icon: 'flag', color: 'indigo', goal: 10, value: () => pathDone('test') },
  { id: 'exam1', title: 'Abschnitt gemeistert', desc: 'Bestehe eine Abschlussprüfung.', icon: 'crown', color: 'yellow', goal: 1, value: () => pathDone('exam') },
  { id: 'c2', title: 'Meisterschaft', desc: 'Bestehe die Abschlussprüfung C2.', icon: 'crown', color: 'orange', goal: 1, value: () => (store.state.path.done['C2:EXAM'] ? 1 : 0) },
  { id: 'xp1000', title: 'Tausend XP', desc: 'Sammle 1.000 XP.', icon: 'bolt', color: 'yellow', goal: 1000, value: () => store.state.xp },
  { id: 'xp10000', title: 'Zehntausend XP', desc: 'Sammle 10.000 XP.', icon: 'bolt', color: 'orange', goal: 10000, value: () => store.state.xp },
  { id: 'night', title: 'Nachteule', desc: 'Lerne nach 22 Uhr.', icon: 'moon', color: 'indigo', goal: 1, value: () => c().night },
  { id: 'early', title: 'Frühaufsteher', desc: 'Lerne vor 7 Uhr morgens.', icon: 'sun', color: 'yellow', goal: 1, value: () => c().early },
  { id: 'custom10', title: 'Eigene Sammlung', desc: 'Füge 10 eigene Vokabeln hinzu.', icon: 'plus', color: 'teal', goal: 10, value: () => store.state.custom.length },
];

export function checkAchievements() {
  const got = store.state.achievements;
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (got[a.id]) continue;
    if (a.value() >= a.goal) {
      got[a.id] = Date.now();
      fresh.push(a);
    }
  }
  if (fresh.length) store.save();
  return fresh;
}

// ---------- Session completion ----------
const XP_RULES = {
  lesson: (s) => 10 + (s.perfect ? 5 : 0),
  profi: (s) => 15 + (s.perfect ? 5 : 0),
  review: (s) => 10 + (s.perfect ? 5 : 0),
  test: (s) => (s.passed ? 20 + (s.perfect ? 5 : 0) : 5),
  exam: (s) => (s.passed ? 40 + (s.perfect ? 10 : 0) : 10),
  jump: (s) => (s.passed ? 30 : 5),
  placement: () => 10,
  practice: (s) => Math.max(5, Math.min(25, s.correct)) + (s.perfect && s.answers >= 8 ? 3 : 0),
};

const LESSON_KINDS = new Set(['lesson', 'profi', 'review']);

/**
 * Book a finished session: XP, streak, goal, quests, counters, history, achievements.
 * Returns what changed so the results screen can celebrate it.
 */
export function finishSession(sum) {
  const s = store.state;
  const today = todayKey();
  const hour = new Date().getHours();
  const levelBefore = levelInfo().level;
  const streakBefore = streakNow();
  const goal = s.settings.dailyGoal;
  const xpBefore = todayXp();

  const base = (XP_RULES[sum.kind] || XP_RULES.practice)(sum);
  const xp = base + (sum.answers > 0 ? sum.bonus || 0 : 0);
  s.xp += xp;

  const log = dayLog(today);
  log.xp += xp;
  log.answers += sum.answers;
  log.correct += sum.correct;
  log.secs += sum.seconds;
  log.sessions += 1;
  log.newWords += sum.newWords;
  if (LESSON_KINDS.has(sum.kind)) log.lessons += 1;

  // Streak: any completed session counts for the day.
  const st = s.streak;
  if (st.last !== today) {
    st.current = st.last && dayDiff(st.last, today) === 1 ? st.current + 1 : 1;
    st.last = today;
    st.best = Math.max(st.best, st.current);
  }

  // Daily goal
  const xpAfter = xpBefore + xp;
  const goalReachedNow = xpBefore < goal && xpAfter >= goal;
  const k = s.counters;
  if (goalReachedNow) {
    k.goalStreak = k.lastGoalDay && dayDiff(k.lastGoalDay, today) === 1 ? k.goalStreak + 1 : 1;
    k.lastGoalDay = today;
    k.goalBest = Math.max(k.goalBest, k.goalStreak);
  }

  // Counters
  k.sessions += 1;
  k.seconds += sum.seconds;
  k.answers += sum.answers;
  k.correct += sum.correct;
  k.reviewed += sum.reviewCorrect;
  k.listening += sum.listening;
  k.speaking += sum.speaking;
  k.typed += sum.typed;
  k.maxCombo = Math.max(k.maxCombo, sum.maxCombo);
  if (LESSON_KINDS.has(sum.kind)) k.lessons += 1;
  if (sum.perfect && sum.answers >= 5) k.perfect += 1;
  if (sum.kind === 'test' && sum.passed) k.tests += 1;
  if (sum.kind === 'exam' && sum.passed) k.exams += 1;
  if (hour >= 22 || hour < 4) k.night += 1;
  if (hour >= 4 && hour < 7) k.early += 1;

  const quests = questUpdate({
    xp,
    lessons: LESSON_KINDS.has(sum.kind) ? 1 : 0,
    reviewed: sum.reviewCorrect,
    combo: sum.maxCombo,
    perfect: sum.perfect && sum.answers >= 5 ? 1 : 0,
    newWords: sum.newWords,
    listening: sum.listening,
    typed: sum.typed,
  });

  s.history.unshift({
    t: Date.now(),
    kind: sum.kind,
    title: sum.title,
    xp,
    acc: Math.round(sum.acc * 100),
    n: sum.answers,
    secs: sum.seconds,
    passed: sum.passed,
  });
  if (s.history.length > 300) s.history.length = 300;

  const achievements = checkAchievements();
  store.saveNow();

  const levelAfter = levelInfo().level;
  return {
    xp,
    levelUp: levelAfter > levelBefore ? levelAfter : null,
    streak: { before: streakBefore, after: streakNow(), extended: streakNow() > streakBefore },
    goal: { target: goal, before: xpBefore, after: xpAfter, reachedNow: goalReachedNow },
    quests,
    achievements,
  };
}

/** Last n days of XP, oldest first. */
export function xpSeries(n = 7) {
  const today = todayKey();
  return Array.from({ length: n }, (_, i) => {
    const key = addDays(today, i - (n - 1));
    return { key, xp: store.state.days[key]?.xp || 0, log: store.state.days[key] || null };
  });
}
