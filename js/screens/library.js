// Vocabulary library: search, filters, word details, custom words.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, iconButton, segmented, levelChip, stageMeter, openSheet, dialog, toast, emptyState } from '../ui/components.js';
import { wordHead, metaRow, exampleEl, chips, posLabel } from '../ui/wordview.js';
import { store } from '../core/store.js';
import { vocab, getWord, LEVELS, POS_LABEL, syncCustomWords, topicTitle } from '../core/vocab.js';
import { canonEn, canonDe } from '../core/answer.js';
import { isLearned, isDifficult, stageIndex, STAGES } from '../core/srs.js';
import { markKnownManually, resetWord } from '../core/learning.js';
import { checkAchievements } from '../core/gamify.js';
import { router } from '../router.js';
import { fmt, formatDue, debounce, uid } from '../core/util.js';

export const title = 'Wörter';

const view = { q: '', filter: 'all', level: 'all', limit: 80 };
const LEVEL_ORDER = { B1: 0, B2: 1, C1: 2, C2: 3 };

function matches(w, q) {
  if (!q) return 0;
  const en = w._en;
  const qe = canonEn(q);
  const qd = canonDe(q);
  if (en === qe) return 4;
  if (en.startsWith(qe)) return 3;
  if ([...w._de].some((d) => d.startsWith(qd))) return 2.5;
  if (en.includes(qe)) return 2;
  if ([...w._de].some((d) => d.includes(qd))) return 1.5;
  if (w.syn.some((s) => canonEn(s).startsWith(qe))) return 1;
  return 0;
}

function filtered() {
  const ws = store.state.words;
  let list = vocab.all.filter((w) => {
    const p = ws[w.id];
    if (view.level !== 'all' && w.level !== view.level) return false;
    if (view.filter === 'learned' && !isLearned(p)) return false;
    if (view.filter === 'difficult' && !isDifficult(p)) return false;
    if (view.filter === 'new' && isLearned(p)) return false;
    if (view.filter === 'custom' && !w.custom) return false;
    return true;
  });
  if (view.q.trim()) {
    list = list.map((w) => [w, matches(w, view.q.trim())]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1] || LEVEL_ORDER[a[0].level] - LEVEL_ORDER[b[0].level]).map(([w]) => w);
  }
  return list;
}

function row(w) {
  const p = store.state.words[w.id];
  return h(
    'li',
    null,
    h('button', { type: 'button', class: 'word-row', onClick: () => openWordSheet(w) },
      h('div', { class: 'word-row-main' },
        h('strong', { lang: 'en' }, w.en),
        h('span', null, w.de),
      ),
      h('div', { class: 'word-row-side' }, w.custom ? h('span', { class: 'chip is-tiny' }, 'Eigen') : null, levelChip(w.level, { small: true }), stageMeter(stageIndex(p))),
    ),
  );
}

let listEl = null;
let countEl = null;

function renderList() {
  if (!listEl) return;
  const list = filtered();
  countEl.textContent = `${fmt(list.length)} ${list.length === 1 ? 'Vokabel' : 'Vokabeln'}`;
  if (!list.length) {
    const noCustom = view.filter === 'custom' && !store.state.custom.length;
    listEl.replaceChildren(
      emptyState({
        icon: noCustom ? 'plus' : 'search',
        title: noCustom ? 'Noch keine eigenen Vokabeln' : 'Keine Treffer',
        text: noCustom ? 'Füge Wörter hinzu, die dir beim Lesen oder Hören begegnen – sie werden wie alle anderen wiederholt.' : 'Ändere die Suche oder die Filter.',
        action: noCustom ? button('Vokabel hinzufügen', { icon: 'plus', onClick: () => openEditor() }) : null,
      }),
    );
    return;
  }
  const ul = h('ul', { class: 'word-list' }, list.slice(0, view.limit).map(row));
  const more = list.length > view.limit
    ? button(`${fmt(Math.min(200, list.length - view.limit))} weitere anzeigen`, { variant: 'secondary', block: true, onClick: () => { view.limit += 200; renderList(); } })
    : null;
  listEl.replaceChildren(ul, more || '');
}

export function render() {
  view.limit = 80;
  const search = h('input', {
    type: 'search',
    class: 'search-input',
    placeholder: 'Englisch oder Deutsch suchen',
    value: view.q,
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
    'aria-label': 'Vokabeln suchen',
  });
  search.addEventListener('input', debounce(() => {
    view.q = search.value;
    view.limit = 80;
    renderList();
  }, 140));

  const filters = segmented(
    [
      { value: 'all', label: 'Alle' },
      { value: 'learned', label: 'Gelernt' },
      { value: 'difficult', label: 'Schwierig' },
      { value: 'new', label: 'Neu' },
      { value: 'custom', label: 'Eigene' },
    ],
    view.filter,
    (v) => { view.filter = v; view.limit = 80; renderList(); },
    { label: 'Filter', cls: 'is-scroll' },
  );

  const levels = segmented(
    [{ value: 'all', label: 'Alle Niveaus' }, ...LEVELS.map((l) => ({ value: l, label: l }))],
    view.level,
    (v) => { view.level = v; view.limit = 80; renderList(); },
    { label: 'Niveau', cls: 'is-compact' },
  );

  listEl = h('div', { class: 'list-host' });
  countEl = h('p', { class: 'muted small list-count', 'aria-live': 'polite' });
  renderList();

  return h(
    'div',
    { class: 'page page-library' },
    h('header', { class: 'page-head has-action' }, h('h1', null, 'Wörter'), button('Neu', { icon: 'plus', variant: 'secondary', size: 'sm', onClick: () => openEditor(), aria: 'Eigene Vokabel hinzufügen' })),
    h('div', { class: 'search-wrap' }, icon('search', { size: 18 }), search),
    filters,
    levels,
    countEl,
    listEl,
  );
}

function progressBlock(w) {
  const p = store.state.words[w.id];
  const st = stageIndex(p);
  if (!isLearned(p)) return h('div', { class: 'detail-progress' }, h('p', { class: 'muted' }, 'Noch nicht gelernt. Das Wort kommt in seiner Lektion auf dem Lernpfad dran.'));
  const line = (label, c) =>
    h('div', { class: 'dp-line' }, h('span', null, label), h('span', { class: 'muted' }, c ? `${c.ivl >= 1 ? `Intervall ${Math.round(c.ivl)} ${Math.round(c.ivl) === 1 ? 'Tag' : 'Tage'}` : 'in Lernphase'} · ${formatDue(c.due)}` : 'noch nicht geübt'));
  return h(
    'div',
    { class: 'detail-progress' },
    h('div', { class: 'dp-stage' }, stageMeter(st), h('strong', null, STAGES[st].label), p.known === 1 && !(p.ok > 0) ? h('span', { class: 'chip is-tiny' }, 'aus Einstufung') : null),
    line('Passiv (verstehen)', p.p),
    line('Aktiv (verwenden)', p.a),
    h('div', { class: 'dp-line' }, h('span', null, 'Antworten'), h('span', { class: 'muted' }, `${p.ok || 0} richtig · ${p.bad || 0} falsch`)),
  );
}

export function openWordSheet(w) {
  const p = store.state.words[w.id];
  let sheet;
  const refresh = () => {
    sheet?.close();
    router.refresh();
  };
  const actions = [];
  if (!(p?.known === 2)) {
    actions.push(button('Kenne ich schon', { variant: 'secondary', icon: 'check', block: true, onClick: () => { markKnownManually(w.id); toast('Wird jetzt nur noch selten abgefragt.'); refresh(); } }));
  }
  if (isLearned(p)) {
    actions.push(button('Lernstand zurücksetzen', {
      variant: 'ghost', icon: 'reset', block: true,
      onClick: async () => {
        const ok = await dialog({ title: 'Lernstand zurücksetzen?', message: `„${w.en}“ wird wieder als neues Wort behandelt.`, actions: [{ label: 'Abbrechen', value: false, cancel: true }, { label: 'Zurücksetzen', value: true, variant: 'danger' }] });
        if (ok) { resetWord(w.id); refresh(); }
      },
    }));
  }
  if (w.custom) {
    actions.push(button('Bearbeiten', { variant: 'secondary', icon: 'pen', block: true, onClick: () => { sheet.close(); openEditor(store.state.custom.find((c) => c.id === w.id)); } }));
    actions.push(button('Löschen', {
      variant: 'danger-ghost', icon: 'trash', block: true,
      onClick: async () => {
        const ok = await dialog({ title: 'Vokabel löschen?', message: `„${w.en}“ und ihr Lernstand werden entfernt. Das kann nicht rückgängig gemacht werden.`, actions: [{ label: 'Abbrechen', value: false, cancel: true }, { label: 'Löschen', value: true, variant: 'danger' }] });
        if (!ok) return;
        store.state.custom = store.state.custom.filter((c) => c.id !== w.id);
        delete store.state.words[w.id];
        store.save();
        syncCustomWords();
        toast('Vokabel gelöscht', { icon: 'trash' });
        refresh();
      },
    }));
  }

  sheet = openSheet({
    title: w.en,
    content: h(
      'div',
      { class: 'word-detail' },
      metaRow(w, { topic: true }),
      wordHead(w, { speakSlow: true }),
      h('div', { class: 'detail-de' }, w.de),
      w.alt.length ? h('p', { class: 'detail-alt' }, `Auch: ${w.alt.join(', ')}`) : null,
      w.def ? h('section', null, h('h4', null, 'Definition'), h('p', { lang: 'en' }, w.def)) : null,
      w.ex ? h('section', null, h('h4', null, 'Beispiel'), exampleEl(w)) : null,
      w.syn.length ? h('section', null, h('h4', null, 'Synonyme'), chips(w.syn)) : null,
      w.ant.length ? h('section', null, h('h4', null, 'Gegenteil'), chips(w.ant)) : null,
      h('section', null, h('h4', null, 'Lernstand'), progressBlock(w)),
      h('div', { class: 'detail-actions' }, actions),
    ),
  });
}

const csv = (s) => s.split(/[;,]/).map((x) => x.trim()).filter(Boolean);

export function openEditor(existing = null) {
  const f = (name, label, { value = '', placeholder = '', required = false, lang, multiline = false, hint } = {}) => {
    const input = multiline
      ? h('textarea', { name, rows: 2, placeholder, lang, autocapitalize: 'off', spellcheck: 'true' }, value)
      : h('input', { name, type: 'text', value, placeholder, required, lang, autocomplete: 'off', autocapitalize: 'off' });
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label, required ? h('em', null, ' *') : null), input, hint ? h('span', { class: 'field-hint' }, hint) : null);
  };
  const sel = (name, label, options, value) =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), h('select', { name }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));

  const e = existing || {};
  const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const form = h(
    'form',
    { class: 'editor', novalidate: true },
    f('en', 'Englisch', { value: e.en || '', placeholder: 'z. B. serendipity', required: true, lang: 'en' }),
    f('de', 'Deutsch', { value: e.de || '', placeholder: 'z. B. glücklicher Zufall', required: true, lang: 'de' }),
    f('alt', 'Weitere Übersetzungen', { value: (e.alt || []).join(', '), placeholder: 'durch Komma getrennt', lang: 'de', hint: 'Werden beim Eintippen ebenfalls als richtig gewertet.' }),
    h('div', { class: 'field-row' },
      sel('level', 'Niveau', LEVELS.map((l) => [l, l]), e.level || 'C1'),
      sel('pos', 'Wortart', Object.entries(POS_LABEL), e.pos || 'n'),
    ),
    f('def', 'Englische Definition', { value: e.def || '', placeholder: 'optional', lang: 'en', multiline: true }),
    f('ex', 'Beispielsatz', { value: e.ex || '', placeholder: 'optional, z. B. It was pure serendipity that we met.', lang: 'en', multiline: true, hint: 'Enthält der Satz das Wort, entstehen daraus Lückentexte.' }),
    f('syn', 'Synonyme', { value: (e.syn || []).join(', '), placeholder: 'optional, durch Komma getrennt', lang: 'en' }),
    f('ant', 'Gegenteile', { value: (e.ant || []).join(', '), placeholder: 'optional', lang: 'en' }),
    f('ipa', 'Aussprache (IPA)', { value: e.ipa || '', placeholder: 'optional, z. B. ˌserənˈdɪpəti', lang: 'en' }),
    error,
    button(existing ? 'Änderungen speichern' : 'Vokabel speichern', { type: 'submit', block: true, icon: 'check' }),
  );

  const sheet = openSheet({ title: existing ? 'Vokabel bearbeiten' : 'Neue Vokabel', content: form });

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(form).entries());
    const en = d.en.trim().replace(/\s+/g, ' ');
    const de = d.de.trim().replace(/\s+/g, ' ');
    if (!en || !de) {
      error.textContent = 'Bitte gib das englische Wort und die deutsche Übersetzung ein.';
      error.hidden = false;
      return;
    }
    if (/[|[\]]/.test(en + de + d.def + d.ex)) {
      error.textContent = 'Die Zeichen | [ ] sind nicht erlaubt.';
      error.hidden = false;
      return;
    }
    const dupe = vocab.all.find((w) => w._en === canonEn(en) && w.id !== e.id);
    if (dupe) {
      error.textContent = `„${dupe.en}“ gibt es bereits${dupe.custom ? ' in deinen eigenen Vokabeln' : ` in der Bibliothek (${dupe.level})`}.`;
      error.hidden = false;
      return;
    }
    const entry = {
      id: e.id || uid('c'),
      en,
      de,
      alt: csv(d.alt),
      level: d.level,
      pos: d.pos,
      def: d.def.trim(),
      ex: d.ex.trim(),
      syn: csv(d.syn),
      ant: csv(d.ant),
      ipa: d.ipa.trim().replace(/^\/|\/$/g, ''),
      createdAt: e.createdAt || Date.now(),
    };
    const list = store.state.custom;
    const i = list.findIndex((c) => c.id === entry.id);
    if (i >= 0) list[i] = entry;
    else list.push(entry);
    store.save();
    syncCustomWords();
    checkAchievements();
    sheet.close();
    toast(existing ? 'Änderungen gespeichert' : 'Vokabel gespeichert');
    view.filter = 'custom';
    view.q = '';
    router.refresh();
  });
  setTimeout(() => form.querySelector('input')?.focus(), 350);
}
