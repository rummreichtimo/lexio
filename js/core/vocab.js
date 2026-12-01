// Vocabulary library: loading, parsing, indexing, distractors.
//
// Data format (data/*.txt), one entry per line, fields separated by "|":
//   english | pos | ipa | deutsch | alternativen (;) | definition | beispiel mit [Zielform] | synonyme (,) | antonyme (,)
// "!level B2" sets the CEFR level, "@key | Titel | Beschreibung" starts a topic (= unit on the path).
import { canonDe, canonEn } from './answer.js';
import { store } from './store.js';

export const LEVELS = ['B1', 'B2', 'C1', 'C2'];
// Order defines the order of units on the path (node ids are topic-based, so reordering keeps progress).
export const DATA_FILES = ['b1', 'b2d', 'b2a', 'b2b', 'b2c', 'c1a', 'c1b', 'c1c', 'c1d', 'c2a', 'c2b', 'c2c', 'c2d'];

export const POS_LABEL = {
  n: 'Nomen',
  v: 'Verb',
  adj: 'Adjektiv',
  adv: 'Adverb',
  pv: 'Phrasal Verb',
  phr: 'Redewendung',
  exp: 'Ausdruck',
  prep: 'Präposition',
  conj: 'Konjunktion',
};

export const vocab = {
  all: [],
  builtIn: [],
  byId: new Map(),
  byLevel: { B1: [], B2: [], C1: [], C2: [] },
  topics: [],
  enKeys: new Map(), // canonical english -> word
  deKeys: new Map(), // canonical german -> [words]
};

const slug = (s) =>
  s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const list = (s, sep) => (s ? s.split(sep).map((x) => x.trim()).filter(Boolean) : []);

function parseExample(ex, en) {
  const m = ex.match(/\[([^\]]+)\]/);
  if (m) {
    return {
      text: ex.replace(/[[\]]/g, ''),
      cloze: { before: ex.slice(0, m.index).replace(/[[\]]/g, ''), target: m[1], after: ex.slice(m.index + m[0].length).replace(/[[\]]/g, '') },
    };
  }
  const i = ex.toLowerCase().indexOf(en.toLowerCase());
  if (ex && i >= 0) {
    return { text: ex, cloze: { before: ex.slice(0, i), target: ex.slice(i, i + en.length), after: ex.slice(i + en.length) } };
  }
  return { text: ex, cloze: null };
}

export function makeWord(f, level, topic, extra = {}) {
  const [en, pos, ipa, de, alt, def, ex, syn, ant] = f;
  const exParsed = parseExample(ex || '', en);
  const w = {
    id: extra.id || `${slug(en)}`,
    en,
    pos: pos || 'n',
    ipa: ipa || '',
    de,
    alt: list(alt, ';'),
    def: def || '',
    ex: exParsed.text,
    cloze: exParsed.cloze,
    syn: list(syn, ','),
    ant: list(ant, ','),
    level,
    topic,
    custom: !!extra.custom,
  };
  w._en = canonEn(en);
  w._de = new Set([de, ...w.alt].map(canonDe));
  return w;
}

function parseFile(text, problems) {
  const words = [];
  let level = null;
  let topic = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('!level')) {
      level = line.split(/\s+/)[1];
      continue;
    }
    if (line.startsWith('@')) {
      const [key, title, desc] = line.slice(1).split('|').map((s) => s.trim());
      topic = { id: `${level}-${key}`, key, level, title, desc: desc || '', words: [] };
      vocab.topics.push(topic);
      continue;
    }
    const f = line.split('|').map((s) => s.trim());
    if (f.length < 7 || !f[0] || !f[3] || !level || !topic) {
      problems.push(line.slice(0, 60));
      continue;
    }
    const w = makeWord(f, level, topic.id);
    words.push(w);
    topic.words.push(w);
  }
  return words;
}

function index(w) {
  vocab.all.push(w);
  vocab.byId.set(w.id, w);
  if (vocab.byLevel[w.level]) vocab.byLevel[w.level].push(w);
}

export async function loadVocab() {
  const problems = [];
  const texts = await Promise.all(
    DATA_FILES.map((f) =>
      fetch(`data/${f}.txt`)
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.text();
        })
        .catch((err) => {
          problems.push(`Datei ${f}.txt nicht geladen (${err.message})`);
          return '';
        }),
    ),
  );
  if (texts.every((t) => !t)) throw new Error('Die Vokabeldateien konnten nicht geladen werden.');
  const seen = new Set();
  for (const t of texts) {
    for (const w of parseFile(t, problems)) {
      if (seen.has(w._en)) {
        problems.push(`Duplikat: ${w.en}`);
        const topic = vocab.topics.find((x) => x.id === w.topic);
        topic.words = topic.words.filter((x) => x !== w);
        continue;
      }
      seen.add(w._en);
      if (vocab.byId.has(w.id)) w.id = `${w.id}-${w.pos}`;
      index(w);
    }
  }
  vocab.builtIn = vocab.all.slice();
  vocab.topics = vocab.topics.filter((t) => t.words.length);
  if (problems.length) console.warn('[Lexio] Datenhinweise:', problems);
  syncCustomWords();
  return vocab;
}

function addKeys(w) {
  if (!vocab.enKeys.has(w._en)) vocab.enKeys.set(w._en, w);
  for (const k of w._de) {
    if (!vocab.deKeys.has(k)) vocab.deKeys.set(k, []);
    vocab.deKeys.get(k).push(w);
  }
}

/** Rebuild the custom-word part of the index from the saved state. */
export function syncCustomWords() {
  for (const [id, w] of vocab.byId) if (w.custom) vocab.byId.delete(id);
  vocab.all = vocab.builtIn.slice();
  vocab.enKeys = new Map();
  vocab.deKeys = new Map();
  vocab.builtIn.forEach(addKeys);
  for (const c of store.state.custom) {
    const fields = [c.en, c.pos, c.ipa || '', c.de, (c.alt || []).join(';'), c.def || '', c.ex || '', (c.syn || []).join(','), (c.ant || []).join(',')];
    const w = makeWord(fields, c.level || 'B2', 'custom', { id: c.id, custom: true });
    vocab.all.push(w);
    vocab.byId.set(w.id, w);
    addKeys(w);
  }
}

export const getWord = (id) => vocab.byId.get(id) || null;
export const customWords = () => vocab.all.filter((w) => w.custom);

export function isPhrase(w) {
  return w.pos === 'phr' || w.pos === 'exp' || w.en.trim().split(/\s+/).length >= 3;
}

export function topicTitle(id) {
  if (id === 'custom') return 'Eigene Vokabeln';
  return vocab.topics.find((t) => t.id === id)?.title || '';
}

/** Two words conflict as options if they could both be correct. */
export function conflicts(a, b) {
  if (a._en === b._en) return true;
  for (const k of b._de) if (a._de.has(k)) return true;
  const as = a.syn.map((s) => s.toLowerCase());
  const bs = b.syn.map((s) => s.toLowerCase());
  if (as.includes(b.en.toLowerCase()) || bs.includes(a.en.toLowerCase())) return true;
  return false;
}

/**
 * Plausible wrong options for a word: same part of speech, similar level/topic,
 * never a synonym or a word sharing a translation.
 */
export function distractors(w, n = 3, { rnd = Math.random, field = 'en' } = {}) {
  const phrase = isPhrase(w);
  const score = (x) => {
    let s = rnd() * 2;
    if (x.pos === w.pos) s += 3;
    if (isPhrase(x) === phrase) s += 2;
    if (x.level === w.level) s += 1.5;
    if (x.topic === w.topic) s += 1;
    return s;
  };
  const seenText = new Set([norm(w[field])]);
  const out = [];
  const candidates = vocab.all
    .filter((x) => x.id !== w.id && !conflicts(w, x))
    .map((x) => [x, score(x)])
    .sort((a, b) => b[1] - a[1]);
  for (const [x] of candidates) {
    const t = norm(x[field]);
    if (!t || seenText.has(t)) continue;
    seenText.add(t);
    out.push(x);
    if (out.length >= n) break;
  }
  return out;
}

const norm = (s) => String(s || '').toLowerCase().trim();

export function wordsForTopic(topicId) {
  return vocab.topics.find((t) => t.id === topicId)?.words || [];
}
