// Start page: personal overview and the next step.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, ring, progressBar, levelChip, card } from '../ui/components.js';
import { questItem } from '../ui/shell.js';
import { store } from '../core/store.js';
import { getPath, currentNode, unitOf, unitProgress, nodeTitle, NODE_META } from '../core/path.js';
import { streakNow, practicedToday, todayXp, dailyGoal, levelInfo, ensureQuests, ACHIEVEMENTS } from '../core/gamify.js';
import { dueList, forecast } from '../core/session.js';
import { learnedCount, vocabularySize } from '../core/learning.js';
import { stageIndex } from '../core/srs.js';
import { vocab } from '../core/vocab.js';
import { missingEnglishVoice } from '../core/speech.js';
import { startNode, startPractice, startPlacement } from '../ui/launch.js';
import { router } from '../router.js';
import { fmt, formatDate, todayKey } from '../core/util.js';

export const title = 'Start';

function greeting() {
  const hr = new Date().getHours();
  if (hr < 5) return 'Gute Nacht';
  if (hr < 11) return 'Guten Morgen';
  if (hr < 17) return 'Hallo';
  if (hr < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

function continueCard() {
  const cur = currentNode();
  const path = getPath();
  if (!cur) {
    return card([
      h('div', { class: 'continue-top' }, icon('crown', { size: 22, fill: true }), h('span', null, 'Lernpfad abgeschlossen')),
      h('h2', null, 'Du hast alle Abschnitte gemeistert.'),
      h('p', null, 'Halte deinen Wortschatz mit Wiederholungen und dem Profi-Modus frisch.'),
      button('Wiederholen', { onClick: () => router.go('review'), variant: 'inverse' }),
    ], { cls: 'continue-card sec-orange' });
  }
  const sec = path.sections[cur.section];
  const unit = unitOf(cur);
  const up = unit ? unitProgress(unit) : null;
  const meta = NODE_META[cur.kind];
  return card(
    [
      h('div', { class: 'continue-top' }, levelChip(sec.level), h('span', null, unit ? `Abschnitt ${sec.idx + 1} · Einheit ${unit.idx + 1}` : `Abschnitt ${sec.idx + 1}`)),
      h('h2', null, unit ? unit.title : 'Abschlussprüfung'),
      h('p', null, unit ? nodeTitle(cur) : sec.title),
      up ? h('div', { class: 'continue-progress' }, progressBar(up.pct, { color: 'inverse', label: 'Fortschritt der Einheit' }), h('span', null, `${up.done}/${up.total}`)) : null,
      h('div', { class: 'continue-actions' },
        button(cur.kind === 'lesson' ? 'Weiterlernen' : `${meta.label} starten`, { variant: 'inverse', icon: meta.icon, onClick: () => startNode(cur) }),
        h('a', { class: 'continue-link', href: `#/path/${sec.idx}` }, 'Lernpfad ansehen'),
      ),
    ],
    { cls: `continue-card sec-${sec.color}` },
  );
}

export function render() {
  const s = store.state;
  const streak = streakNow();
  const xp = todayXp();
  const goal = dailyGoal();
  const due = dueList().length;
  const fc = forecast(2);
  const size = vocabularySize();
  const learned = learnedCount();
  const mastered = Object.values(s.words).filter((p) => stageIndex(p) === 4).length;
  const lv = levelInfo();
  const quests = ensureQuests();
  const recent = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]).slice(0, 3);

  const header = h(
    'header',
    { class: 'page-head' },
    h('p', { class: 'page-kicker' }, formatDate(todayKey(), { weekday: 'long', day: 'numeric', month: 'long' })),
    h('h1', null, s.profile.name ? `${greeting()}, ${s.profile.name}` : greeting()),
  );

  const voiceCard = missingEnglishVoice()
    ? card([
        h('div', { class: 'row-icon tone-orange' }, icon('speaker', { size: 24 })),
        h('div', { class: 'grow' }, h('h3', null, 'Englische Stimme fehlt'), h('p', { class: 'muted' }, 'Damit Wörter richtig ausgesprochen werden, installiere eine englische Stimme. Bis dahin ist das Vorlesen pausiert.')),
        button('Anleitung', { variant: 'secondary', size: 'sm', onClick: () => router.go('settings') }),
      ], { cls: 'row-card' })
    : null;

  const placementCard = !s.profile.placement
    ? card([
        h('div', { class: 'row-icon tone-blue' }, icon('target', { size: 24 })),
        h('div', { class: 'grow' }, h('h3', null, 'Finde dein Niveau'), h('p', { class: 'muted' }, 'In etwa fünf Minuten bestimmt der Einstufungstest, wo du auf dem Lernpfad startest.')),
        button('Test starten', { variant: 'secondary', size: 'sm', onClick: () => startPlacement({ onDone: () => router.go('path') }) }),
      ], { cls: 'row-card' })
    : null;

  const streakTile = card([
    h('div', { class: `tile-icon ${practicedToday() ? 'tone-orange' : 'tone-muted'}` }, icon('flame', { size: 30, fill: true })),
    h('div', { class: 'tile-value' }, fmt(streak)),
    h('div', { class: 'tile-label' }, streak === 1 ? 'Tag in Folge' : 'Tage in Folge'),
    h('div', { class: 'tile-foot' }, practicedToday() ? `Rekord: ${s.streak.best}` : streak ? 'Lerne heute, um sie zu halten' : 'Starte heute eine Serie'),
  ], { cls: 'tile' });

  const goalTile = card([
    ring(xp / goal, { size: 58, stroke: 7, color: 'yellow', content: icon('bolt', { size: 22, fill: true }), label: `Tagesziel ${xp} von ${goal} XP` }),
    h('div', { class: 'tile-value' }, `${fmt(xp)}`, h('small', null, ` / ${goal} XP`)),
    h('div', { class: 'tile-label' }, 'Tagesziel'),
    h('div', { class: 'tile-foot' }, xp >= goal ? 'Geschafft – stark!' : `Noch ${goal - xp} XP`),
  ], { cls: 'tile' });

  const reviewCard = card([
    h('div', { class: `row-icon ${due ? 'tone-indigo' : 'tone-green'}` }, icon(due ? 'repeat' : 'check', { size: 24 })),
    h('div', { class: 'grow' },
      h('h3', null, due ? `${fmt(due)} ${due === 1 ? 'Wort ist' : 'Wörter sind'} zur Wiederholung fällig` : 'Alles wiederholt'),
      h('p', { class: 'muted' }, due ? 'Kurz wiederholen festigt dein Gedächtnis am stärksten.' : fc[1] ? `Morgen werden ${fc[1]} Wörter fällig.` : 'Lerne neue Wörter auf dem Lernpfad.'),
    ),
    due ? button('Wiederholen', { variant: 'primary', size: 'sm', onClick: () => startPractice('due') }) : null,
  ], { cls: 'row-card' });

  const vocabCard = card([
    h('div', { class: 'card-head' }, h('h3', null, 'Dein Wortschatz'), h('a', { href: '#/stats', class: 'link' }, 'Statistik')),
    h('div', { class: 'kpis' },
      kpi(fmt(learned), 'gelernt'),
      kpi(fmt(size.passive), 'passiv'),
      kpi(fmt(size.active), 'aktiv'),
      kpi(fmt(mastered), 'gemeistert'),
    ),
    h('p', { class: 'muted small' }, `${fmt(vocab.builtIn.length)} Vokabeln in der Bibliothek${s.custom.length ? ` plus ${s.custom.length} eigene` : ''}.`),
  ]);

  const levelCard = card([
    h('div', { class: 'card-head' }, h('h3', null, `Level ${lv.level}`), h('span', { class: 'muted small' }, `${fmt(s.xp)} XP gesamt`)),
    progressBar(lv.pct, { color: 'indigo', label: 'Level-Fortschritt' }),
    h('p', { class: 'muted small' }, `Noch ${fmt(lv.need - lv.into)} XP bis Level ${lv.level + 1}`),
  ]);

  const questsCard = card([
    h('div', { class: 'card-head' }, h('h3', null, 'Tagesaufgaben'), h('span', { class: 'muted small' }, `${quests.filter((q) => q.done).length}/${quests.length}`)),
    h('ul', { class: 'quest-list' }, quests.map(questItem)),
  ], { cls: 'hide-wide' });

  const achCard = recent.length
    ? card([
        h('div', { class: 'card-head' }, h('h3', null, 'Neueste Erfolge'), h('a', { href: '#/achievements', class: 'link' }, 'Alle')),
        h('ul', { class: 'mini-badges' }, recent.map((a) => h('li', null, h('span', { class: `badge-ico tone-${a.color}` }, icon(a.icon, { size: 20, fill: true })), h('span', null, a.title)))),
      ])
    : null;

  return h('div', { class: 'page page-home' }, header, voiceCard, continueCard(), placementCard, h('div', { class: 'tile-grid' }, streakTile, goalTile), reviewCard, questsCard, vocabCard, levelCard, achCard);
}

function kpi(value, label) {
  return h('div', { class: 'kpi' }, h('strong', null, value), h('span', null, label));
}
