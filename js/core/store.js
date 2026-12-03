// Persistent app state (localStorage), schema defaults, export/import.
import { debounce, todayKey } from './util.js';

const KEY = 'lexio.state.v1';
export const APP_VERSION = '1.2.1';
export const SCHEMA = 1;

export const DEFAULT_SETTINGS = {
  design: 'sakura', // see js/ui/designs.js
  theme: 'system', // Tag/Nacht for designs with a night variant: system | light | dark
  ambient: true, // animated design background
  dailyGoal: 30, // XP per day
  direction: 'balanced', // balanced | en-de | de-en
  tolerance: 'normal', // strict | normal | lenient
  accent: 'en-GB',
  voice: '', // voiceURI of a chosen English voice; empty = pick automatically
  rate: 0.9,
  autoplay: true,
  listening: true,
  speaking: true,
  sounds: true,
  haptics: true,
  reduceMotion: false,
};

function fresh() {
  return {
    schema: SCHEMA,
    createdAt: Date.now(),
    profile: { name: '', onboarded: false, placement: null },
    settings: { ...DEFAULT_SETTINGS },
    xp: 0,
    streak: { current: 0, best: 0, last: null },
    days: {}, // YYYY-MM-DD -> { xp, answers, correct, secs, sessions, lessons, newWords }
    words: {}, // wordId -> progress (see learning.js)
    custom: [], // user-created vocabulary
    path: { done: {}, skipTo: 0 },
    counters: {
      lessons: 0, perfect: 0, sessions: 0, seconds: 0, answers: 0, correct: 0,
      reviewed: 0, listening: 0, speaking: 0, typed: 0, fixed: 0, maxCombo: 0,
      tests: 0, exams: 0, night: 0, early: 0, goalStreak: 0, goalBest: 0, lastGoalDay: null,
    },
    skill: 0.75, // rolling accuracy, drives adaptive difficulty
    quests: { date: null, list: [] },
    achievements: {}, // id -> unlock timestamp
    history: [], // recent sessions
  };
}

/** Fill in defaults for keys missing in older saves (non-destructive). */
function merge(base, data) {
  if (data === undefined || data === null) return base;
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return data;
  if (typeof data !== 'object' || Array.isArray(data)) return base;
  const out = { ...base };
  for (const k of Object.keys(data)) {
    const b = base[k];
    const isPlainDefault = b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).length > 0;
    out[k] = isPlainDefault ? merge(b, data[k]) : data[k];
  }
  return out;
}

const listeners = new Set();

export const store = {
  state: fresh(),
  storageOk: true,
  lastError: null,

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      this.state = raw ? merge(fresh(), JSON.parse(raw)) : fresh();
    } catch (err) {
      this.storageOk = false;
      this.lastError = err;
      this.state = fresh();
    }
  },

  saveNow() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
      this.storageOk = true;
    } catch (err) {
      this.storageOk = false;
      this.lastError = err;
      this.notify('storage-error');
    }
  },

  save: null, // debounced, assigned below

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  notify(reason) {
    for (const fn of listeners) fn(reason);
  },

  exportData() {
    return {
      app: 'lexio',
      schema: SCHEMA,
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      state: this.state,
    };
  },

  importData(obj) {
    if (!obj || obj.app !== 'lexio' || typeof obj.state !== 'object' || obj.state === null) {
      throw new Error('Diese Datei ist kein Lexio-Backup.');
    }
    if (typeof obj.state.words !== 'object' || typeof obj.state.settings !== 'object') {
      throw new Error('Das Backup ist unvollständig oder beschädigt.');
    }
    this.state = merge(fresh(), obj.state);
    this.saveNow();
  },

  reset() {
    this.state = fresh();
    this.saveNow();
  },

  bytes() {
    try {
      return new Blob([localStorage.getItem(KEY) || '']).size;
    } catch {
      return 0;
    }
  },
};

store.save = debounce(() => store.saveNow(), 350);

/** Per-day activity log entry (created on demand). */
export function dayLog(key = todayKey()) {
  const days = store.state.days;
  return (days[key] ||= { xp: 0, answers: 0, correct: 0, secs: 0, sessions: 0, lessons: 0, newWords: 0 });
}

// Never lose progress when the tab is hidden or closed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') store.saveNow();
});
window.addEventListener('pagehide', () => store.saveNow());
