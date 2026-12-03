// First-run onboarding: welcome, design, goal, accent, placement test.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button } from '../ui/components.js';
import { logo } from '../ui/shell.js';
import { designPicker } from '../ui/designpicker.js';
import { store } from '../core/store.js';
import { vocab } from '../core/vocab.js';
import { speak, missingEnglishVoice } from '../core/speech.js';
import { voiceHelp } from '../ui/voicehelp.js';
import { startPlacement } from '../ui/launch.js';
import { router } from '../router.js';
import { fmt } from '../core/util.js';

const GOALS = [
  { value: 10, title: 'Locker', text: 'ca. 5 Min. am Tag' },
  { value: 20, title: 'Normal', text: 'ca. 10 Min. am Tag' },
  { value: 30, title: 'Ernsthaft', text: 'ca. 15 Min. am Tag' },
  { value: 50, title: 'Intensiv', text: 'ca. 25 Min. am Tag' },
];

export function showOnboarding() {
  const s = store.state;
  let step = 0;
  const body = h('div', { class: 'ob-body' });
  const dots = h('div', { class: 'ob-dots', 'aria-hidden': 'true' });
  const root = h('div', { class: 'onboarding', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Willkommen bei Lexio' }, h('div', { class: 'ob-card' }, dots, body));
  document.body.append(root);
  document.body.classList.add('is-playing');

  const finish = (withTest) => {
    s.profile.onboarded = true;
    store.saveNow();
    root.classList.add('is-leaving');
    setTimeout(() => {
      root.remove();
      document.body.classList.remove('is-playing');
      if (withTest) startPlacement({ onDone: () => router.go('path') });
      else router.go('path');
    }, 220);
  };

  const choice = (selected, onPick, items) =>
    h('div', { class: 'ob-choices', role: 'radiogroup' }, items.map((it) =>
      h('button', { type: 'button', role: 'radio', 'aria-checked': String(it.value === selected), class: `ob-choice ${it.value === selected ? 'is-on' : ''}`, onClick: () => onPick(it.value) },
        h('strong', null, it.title), h('span', null, it.text)),
    ));

  const steps = [
    () => [
      h('div', { class: 'ob-logo' }, logo(76)),
      h('h1', null, 'Willkommen bei Lexio'),
      h('p', { class: 'ob-lead' }, 'Erweitere deinen englischen Wortschatz gezielt von B1 bis C2 – mit Wörtern, die im Englischen wirklich verwendet werden.'),
      h('ul', { class: 'ob-points' },
        h('li', null, icon('book', { size: 20 }), h('span', null, `${fmt(vocab.builtIn.length)} Vokabeln mit Definition, Beispielsatz und Aussprache`)),
        h('li', null, icon('repeat', { size: 20 }), h('span', null, 'Spaced Repetition: Schwieriges öfter, Bekanntes seltener')),
        h('li', null, icon('heart', { size: 20 }), h('span', null, 'Kostenlos, ohne Werbung, ohne Limits')),
      ),
      button('Los geht’s', { block: true, onClick: () => go(1) }),
    ],
    () => [
      h('h1', null, 'Wähle dein Design'),
      h('p', { class: 'ob-lead' }, 'Zehn Looks, von Kirschblüten bis Sternenfeld. Tippe eins an, die App wechselt sofort. Du kannst es jederzeit in den Einstellungen ändern.'),
      designPicker(),
      button('Weiter', { block: true, onClick: () => go(2) }),
    ],
    () => {
      const name = h('input', { type: 'text', class: 'ob-input', placeholder: 'Wie dürfen wir dich nennen? (optional)', value: s.profile.name, maxlength: 30, autocomplete: 'given-name', 'aria-label': 'Name' });
      name.addEventListener('input', () => { s.profile.name = name.value.trim(); });
      return [
        h('h1', null, 'Dein Tagesziel'),
        h('p', { class: 'ob-lead' }, 'Wie viel möchtest du täglich lernen? Du kannst das jederzeit ändern – und natürlich immer mehr lernen.'),
        name,
        choice(s.settings.dailyGoal, (v) => { s.settings.dailyGoal = v; render(); }, GOALS.map((g) => ({ value: g.value, title: `${g.title} · ${g.value} XP`, text: g.text }))),
        button('Weiter', { block: true, onClick: () => go(3) }),
      ];
    },
    () => [
      h('h1', null, 'Welcher Akzent?'),
      h('p', { class: 'ob-lead' }, 'Wörter und Beispielsätze werden vorgelesen. Tippe auf eine Option, um sie zu hören.'),
      choice(s.settings.accent, (v) => { s.settings.accent = v; speak('Hello! Shall we expand your vocabulary?'); render(); }, [
        { value: 'en-GB', title: 'Britisches Englisch', text: 'wie in London' },
        { value: 'en-US', title: 'Amerikanisches Englisch', text: 'wie in New York' },
      ]),
      missingEnglishVoice() ? h('div', { class: 'card voice-card' }, voiceHelp()) : null,
      button('Weiter', { block: true, onClick: () => go(4) }),
    ],
    () => [
      h('div', { class: 'ob-hero-icon' }, icon('target', { size: 44 })),
      h('h1', null, 'Wo stehst du?'),
      h('p', { class: 'ob-lead' }, 'Der Einstufungstest passt sich deinen Antworten an und dauert etwa fünf Minuten. Danach startest du genau auf deinem Niveau – bekannte Wörter überspringst du.'),
      button('Einstufungstest starten', { block: true, icon: 'target', onClick: () => finish(true) }),
      button('Ohne Test bei B1 beginnen', { block: true, variant: 'ghost', onClick: () => finish(false) }),
    ],
  ];

  function render() {
    body.replaceChildren(...steps[step]());
    dots.replaceChildren(...steps.map((_, i) => h('i', { class: i === step ? 'on' : '' })));
  }
  function go(i) {
    step = i;
    store.save();
    body.classList.remove('enter');
    void body.offsetWidth;
    body.classList.add('enter');
    render();
    body.querySelector('button, input')?.focus({ preventScroll: true });
  }
  render();
}
