// Learning path: sections (CEFR level) → units (topics) → nodes (lessons, reviews, tests).
import { vocab, LEVELS } from './vocab.js';
import { store } from './store.js';
import { chunkBalanced } from './util.js';
import { isLearned, stageIndex } from './srs.js';

export const SECTION_META = {
  B1: { title: 'Solides Fundament', color: 'green', desc: 'Sicherer Alltagswortschatz als Basis für alles Weitere.' },
  B2: { title: 'Sicher im Ausdruck', color: 'blue', desc: 'Präzise Wörter für Beruf, Medien, Diskussionen und Phrasal Verbs.' },
  C1: { title: 'Souverän formulieren', color: 'indigo', desc: 'Akademisches Englisch, nuancierte Verben und idiomatische Wendungen.' },
  C2: { title: 'Meisterschaft', color: 'orange', desc: 'Gehobene, literarische und seltene Ausdrücke auf muttersprachlichem Niveau.' },
};

export const NODE_META = {
  lesson: { label: 'Lektion', icon: 'star', xp: 10 },
  review: { label: 'Wiederholung', icon: 'dumbbell', xp: 10 },
  test: { label: 'Zwischenprüfung', icon: 'flag', xp: 20, pass: 0.75 },
  exam: { label: 'Abschlussprüfung', icon: 'crown', xp: 40, pass: 0.8 },
};

let PATH = { sections: [], nodes: [], byId: new Map() };

export function buildPath() {
  const sections = [];
  const nodes = [];
  LEVELS.forEach((level, si) => {
    const topics = vocab.topics.filter((t) => t.level === level && t.words.length);
    const units = topics.map((t, ui) => {
      const ids = t.words.map((w) => w.id);
      const lessons = chunkBalanced(ids, 6);
      const unitNodes = [];
      lessons.forEach((ws, li) => {
        unitNodes.push({ id: `${t.id}:L${li + 1}`, kind: 'lesson', words: ws, li, count: lessons.length });
        const isThird = (li + 1) % 3 === 0;
        if (isThird && li < lessons.length - 1) {
          unitNodes.push({ id: `${t.id}:R${(li + 1) / 3}`, kind: 'review', words: lessons.slice(0, li + 1).flat() });
        }
      });
      unitNodes.push({ id: `${t.id}:T`, kind: 'test', words: ids });
      return { id: t.id, idx: ui, title: t.title, desc: t.desc, words: ids, nodes: unitNodes, section: si };
    });
    const words = units.flatMap((u) => u.words);
    const exam = { id: `${level}:EXAM`, kind: 'exam', words };
    sections.push({ level, idx: si, ...SECTION_META[level], units, exam, words });
  });

  for (const sec of sections) {
    for (const u of sec.units) {
      for (const n of u.nodes) {
        Object.assign(n, { section: sec.idx, unit: u.idx, gi: nodes.length });
        nodes.push(n);
      }
    }
    Object.assign(sec.exam, { section: sec.idx, unit: -1, gi: nodes.length });
    nodes.push(sec.exam);
  }
  PATH = { sections, nodes, byId: new Map(nodes.map((n) => [n.id, n])) };
  return PATH;
}

export const getPath = () => PATH;
export const nodeById = (id) => PATH.byId.get(id);

function sectionStart(idx) {
  return PATH.nodes.find((n) => n.section >= idx)?.gi ?? PATH.nodes.length;
}

/** The first node that is neither done nor skipped. */
export function currentNode() {
  const { done, skipTo } = store.state.path;
  const start = sectionStart(skipTo || 0);
  for (let i = start; i < PATH.nodes.length; i++) {
    if (!done[PATH.nodes[i].id]) return PATH.nodes[i];
  }
  return null; // whole path finished
}

/** done | skipped | current | locked */
export function nodeStatus(node) {
  const { done, skipTo } = store.state.path;
  if (done[node.id]) return 'done';
  const cur = currentNode();
  if (cur && node.gi === cur.gi) return 'current';
  if (node.section < (skipTo || 0)) return 'skipped';
  if (!cur || node.gi < cur.gi) return 'done';
  return 'locked';
}

export function isPlayable(node) {
  return nodeStatus(node) !== 'locked';
}

export function currentSectionIdx() {
  const cur = currentNode();
  return cur ? cur.section : PATH.sections.length - 1;
}

export function unitOf(node) {
  if (node.unit < 0) return null;
  return PATH.sections[node.section].units[node.unit];
}

export function sectionProgress(sec) {
  const all = [...sec.units.flatMap((u) => u.nodes), sec.exam];
  const st = all.map(nodeStatus);
  const done = st.filter((s) => s === 'done' || s === 'skipped').length;
  return { done, total: all.length, pct: all.length ? done / all.length : 0 };
}

export function unitProgress(unit) {
  const st = unit.nodes.map(nodeStatus);
  const done = st.filter((s) => s === 'done' || s === 'skipped').length;
  return { done, total: unit.nodes.length, pct: done / unit.nodes.length };
}

export function wordsLearnedIn(ids) {
  const ws = store.state.words;
  return ids.filter((id) => isLearned(ws[id]) && (ws[id].ok > 0 || ws[id].known > 1)).length;
}

export function masteredIn(ids) {
  const ws = store.state.words;
  return ids.filter((id) => stageIndex(ws[id]) >= 3).length;
}

export function markNodeDone(node, result) {
  const done = store.state.path.done;
  const prev = done[node.id];
  done[node.id] = {
    t: Date.now(),
    best: Math.max(prev?.best || 0, Math.round(result.acc * 100)),
    count: (prev?.count || 0) + 1,
    profi: prev?.profi || !!result.profi,
  };
}

/** Lesson label "Lektion 3 von 8" etc. */
export function nodeTitle(node) {
  if (node.kind === 'lesson') return `Lektion ${node.li + 1} von ${node.count}`;
  return NODE_META[node.kind].label;
}
