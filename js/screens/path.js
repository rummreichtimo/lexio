// Interactive learning path: units with zig-zag stations, popovers, unit word lists.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, iconButton, progressBar, levelChip, openSheet, stageMeter } from '../ui/components.js';
import { store } from '../core/store.js';
import { getWord } from '../core/vocab.js';
import { getPath, currentNode, currentSectionIdx, nodeStatus, unitProgress, sectionProgress, nodeTitle, NODE_META, wordsLearnedIn } from '../core/path.js';
import { stageIndex } from '../core/srs.js';
import { startNode, startJump } from '../ui/launch.js';
import { clamp, plural } from '../core/util.js';

export const title = 'Lernpfad';

const OFFSETS = [0, 0.9, 1.5, 0.9, 0, -0.9, -1.5, -0.9];

let popover = null;
function closePopover() {
  if (!popover) return;
  popover.anchor.classList.remove('is-open');
  popover.el.remove();
  popover = null;
  document.removeEventListener('pointerdown', onOutside, true);
}
function onOutside(e) {
  if (popover && !popover.el.contains(e.target) && !popover.anchor.contains(e.target)) closePopover();
}

function nodeInfo(node, status) {
  const n = node.words.length;
  if (node.kind === 'lesson') {
    const learned = wordsLearnedIn(node.words);
    return status === 'done' ? `${plural(n, 'Wort', 'Wörter')} · ${learned} gelernt` : `${plural(n, 'neues Wort', 'neue Wörter')}`;
  }
  if (node.kind === 'review') return `Gezielte Wiederholung aus ${plural(n, 'Wort', 'Wörtern')}`;
  if (node.kind === 'test') return `${Math.min(16, n)} Aufgaben · ${Math.round(NODE_META.test.pass * 100)} % zum Bestehen`;
  return `${Math.min(24, n)} Aufgaben · ${Math.round(NODE_META.exam.pass * 100)} % zum Bestehen`;
}

function openPopover(anchor, node, unit, sec) {
  if (popover?.node === node) {
    closePopover();
    return;
  }
  closePopover();
  const status = nodeStatus(node);
  const meta = NODE_META[node.kind];
  const done = store.state.path.done[node.id];
  const actions = [];
  if (status === 'locked') {
    actions.push(button('Gesperrt', { variant: 'secondary', disabled: true, block: true, icon: 'lock' }));
  } else if (status === 'done') {
    actions.push(button(`Wiederholen · +${meta.xp} XP`, { variant: 'inverse', block: true, onClick: () => { closePopover(); startNode(node); } }));
    if (node.kind === 'lesson') actions.push(button('Profi-Modus · +15 XP', { variant: 'inverse-ghost', block: true, icon: 'crown', onClick: () => { closePopover(); startNode(node, { profi: true }); } }));
  } else {
    actions.push(button(`${status === 'skipped' ? 'Trotzdem üben' : 'Starten'} · +${meta.xp} XP`, { variant: 'inverse', block: true, onClick: () => { closePopover(); startNode(node); } }));
  }
  const words = node.kind === 'lesson' && status !== 'locked'
    ? h('div', { class: 'pop-words', lang: 'en' }, node.words.map(getWord).filter(Boolean).map((w) => h('span', null, w.en)))
    : null;
  const el = h(
    'div',
    { class: `popover sec-${sec.color} is-${status}`, role: 'dialog', 'aria-label': nodeTitle(node) },
    h('h3', null, unit ? `${nodeTitle(node)}` : meta.label),
    h('p', null, status === 'locked' ? 'Schließe zuerst die vorherigen Stationen ab.' : nodeInfo(node, status)),
    done ? h('p', { class: 'pop-meta' }, `Bestwert ${done.best} % · ${done.count}× abgeschlossen${done.profi ? ' · Profi' : ''}`) : null,
    status === 'skipped' ? h('p', { class: 'pop-meta' }, 'Übersprungen – du kannst die Station jederzeit üben.') : null,
    words,
    h('div', { class: 'pop-actions' }, actions),
  );
  const wrap = anchor.closest('.node-wrap');
  wrap.append(el);
  anchor.classList.add('is-open');
  popover = { el, anchor, node };
  document.addEventListener('pointerdown', onOutside, true);
  requestAnimationFrame(() => {
    el.classList.add('is-in');
    const r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 90) window.scrollBy({ top: r.bottom - window.innerHeight + 110, behavior: 'smooth' });
  });
}

function nodeEl(node, i, unit, sec) {
  const status = nodeStatus(node);
  const meta = NODE_META[node.kind];
  const done = store.state.path.done[node.id];
  const ic = status === 'locked' ? 'lock' : status === 'done' && node.kind === 'lesson' ? (done?.profi ? 'crown' : 'check') : meta.icon;
  const label = `${unit ? `${unit.title}, ` : ''}${nodeTitle(node)}, ${{ done: 'abgeschlossen', skipped: 'übersprungen', current: 'aktuell', locked: 'gesperrt' }[status]}`;
  const btn = h(
    'button',
    { type: 'button', class: `node node-${node.kind} is-${status}`, 'aria-label': label, onClick: () => openPopover(btn, node, unit, sec) },
    icon(ic, { size: node.kind === 'exam' ? 36 : 30, fill: true }),
  );
  return h(
    'div',
    { class: `node-wrap kind-${node.kind}`, style: { '--x': String(node.kind === 'exam' || node.kind === 'test' ? 0 : OFFSETS[i % OFFSETS.length]) }, dataset: { node: node.id } },
    status === 'current' ? h('div', { class: 'node-bubble', 'aria-hidden': 'true' }, node.kind === 'lesson' ? 'Start' : meta.label) : null,
    btn,
  );
}

export function openUnitWords(unit, sec) {
  const ws = store.state.words;
  const list = h(
    'ul',
    { class: 'word-list' },
    unit.words.map(getWord).filter(Boolean).map((w) =>
      h('li', { class: 'word-row is-static' },
        h('div', { class: 'word-row-main' }, h('strong', { lang: 'en' }, w.en), h('span', null, w.de)),
        stageMeter(stageIndex(ws[w.id])),
      ),
    ),
  );
  openSheet({
    title: unit.title,
    content: [h('p', { class: 'muted' }, `${sec.level} · ${plural(unit.words.length, 'Wort', 'Wörter')} · ${wordsLearnedIn(unit.words)} gelernt`), unit.desc ? h('p', null, unit.desc) : null, list],
  });
}

function unitBanner(unit, sec) {
  const up = unitProgress(unit);
  return h(
    'section',
    { class: `unit-banner sec-${sec.color}` },
    h('div', { class: 'unit-text' },
      h('p', { class: 'unit-kicker' }, `Einheit ${unit.idx + 1}`),
      h('h2', null, unit.title),
      unit.desc ? h('p', { class: 'unit-desc' }, unit.desc) : null,
      h('div', { class: 'unit-progress' }, progressBar(up.pct, { color: 'inverse', label: 'Fortschritt der Einheit' }), h('span', null, `${up.done}/${up.total}`)),
    ),
    h('button', { type: 'button', class: 'unit-words-btn', onClick: () => openUnitWords(unit, sec), 'aria-label': `Wörter der Einheit ${unit.title}` }, icon('book', { size: 22 }), h('span', null, 'Wörter')),
  );
}

export function render(param) {
  closePopover();
  const path = getPath();
  const curSec = currentSectionIdx();
  const idx = param !== '' && !Number.isNaN(Number(param)) ? clamp(Number(param), 0, path.sections.length - 1) : curSec;
  const sec = path.sections[idx];
  const sp = sectionProgress(sec);
  const locked = idx > curSec;

  const head = h(
    'div',
    { class: `path-head sec-${sec.color}` },
    iconButton('chevronLeft', { label: 'Vorheriger Abschnitt', cls: 'path-nav', onClick: () => idx > 0 && (location.hash = `#/path/${idx - 1}`) }),
    h('a', { class: 'path-head-main', href: '#/sections' },
      h('span', { class: 'path-head-kicker' }, `Abschnitt ${idx + 1} · ${sec.level}`),
      h('span', { class: 'path-head-title' }, sec.title),
    ),
    iconButton('layers', { label: 'Alle Abschnitte', cls: 'path-nav', onClick: () => (location.hash = '#/sections') }),
    iconButton('chevronRight', { label: 'Nächster Abschnitt', cls: 'path-nav', onClick: () => idx < path.sections.length - 1 && (location.hash = `#/path/${idx + 1}`) }),
  );
  head.querySelector('.path-nav').disabled = idx === 0;
  head.querySelectorAll('.path-nav')[2].disabled = idx === path.sections.length - 1;

  const lockBanner = locked
    ? h('div', { class: 'card lock-card' },
        h('div', { class: 'row-icon tone-muted' }, icon('lock', { size: 24 })),
        h('div', { class: 'grow' }, h('h3', null, 'Dieser Abschnitt ist noch gesperrt'), h('p', { class: 'muted' }, `Bestehe einen kurzen Test zu ${path.sections[idx - 1].level} mit 80 %, um direkt hierher zu springen.`)),
        button('Hierher springen', { variant: 'primary', size: 'sm', icon: 'bolt', onClick: () => startJump(idx) }),
      )
    : null;

  const units = sec.units.map((u) =>
    h('div', { class: 'unit' }, unitBanner(u, sec), h('div', { class: 'nodes' }, u.nodes.map((n, i) => nodeEl(n, i, u, sec)))),
  );

  const examStatus = nodeStatus(sec.exam);
  const exam = h(
    'div',
    { class: 'unit unit-exam' },
    h('div', { class: `exam-banner sec-${sec.color}` }, icon('crown', { size: 22, fill: true }), h('span', null, `Abschlussprüfung ${sec.level}`)),
    h('div', { class: 'nodes' }, nodeEl(sec.exam, 0, null, sec)),
    examStatus === 'done' ? h('p', { class: 'section-done' }, `Abschnitt ${sec.level} abgeschlossen.`) : null,
  );

  const nextSec = path.sections[idx + 1];
  const nextCard = nextSec
    ? h('a', { class: `card next-section sec-${nextSec.color}`, href: `#/path/${idx + 1}` },
        levelChip(nextSec.level),
        h('div', { class: 'grow' }, h('h3', null, `Weiter: ${nextSec.title}`), h('p', { class: 'muted' }, nextSec.desc)),
        icon('chevronRight', { size: 22 }),
      )
    : null;

  return h(
    'div',
    { class: 'page page-path' },
    head,
    h('div', { class: 'path-summary' }, progressBar(sp.pct, { color: sec.color, label: 'Fortschritt im Abschnitt' }), h('span', null, `${sp.done} von ${sp.total} Stationen`)),
    lockBanner,
    h('div', { class: `path-units sec-${sec.color} ${locked ? 'is-locked' : ''}` }, units, exam),
    nextCard,
  );
}

export function afterRender(el) {
  const cur = currentNode();
  if (!cur) return;
  const target = el.querySelector(`[data-node="${CSS.escape(cur.id)}"]`);
  if (target) {
    const r = target.getBoundingClientRect();
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - window.innerHeight * 0.42), behavior: 'auto' });
  }
}
