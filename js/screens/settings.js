// Settings in grouped lists: design, learning, audio, appearance, data, install.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, segmented, toggle, dialog, toast } from '../ui/components.js';
import { store, APP_VERSION } from '../core/store.js';
import { vocab, syncCustomWords } from '../core/vocab.js';
import { stt, speak, englishVoices, hasEnglishVoice, missingEnglishVoice, pickVoice, recorded } from '../core/speech.js';
import { voiceHelp } from '../ui/voicehelp.js';
import { applyTheme, currentDesign } from '../ui/theme.js';
import { designPicker } from '../ui/designpicker.js';
import { refreshChrome } from '../ui/shell.js';
import { router } from '../router.js';
import { startPlacement } from '../ui/launch.js';
import { todayKey, fmt } from '../core/util.js';

export const title = 'Einstellungen';

const s = () => store.state.settings;
function set(key, value, { theme = false, rerender = false } = {}) {
  s()[key] = value;
  store.save();
  if (theme) applyTheme();
  refreshChrome();
  if (rerender) router.refresh();
}

function group(titleText, rows, footnote) {
  return h('section', { class: 'group' }, titleText ? h('h2', { class: 'group-title' }, titleText) : null, h('div', { class: 'group-body' }, rows), footnote ? h('p', { class: 'group-foot' }, footnote) : null);
}

function rowItem(label, control, { sub, ic, tone = 'indigo', stacked = false } = {}) {
  return h(
    'div',
    { class: `set-row ${stacked ? 'is-stacked' : ''}` },
    ic ? h('span', { class: `set-icon tone-${tone}` }, icon(ic, { size: 18 })) : null,
    h('div', { class: 'set-label' }, h('span', null, label), sub ? h('small', null, sub) : null),
    h('div', { class: 'set-control' }, control),
  );
}

function linkRow(label, onClick, { ic, tone = 'indigo', danger = false, sub } = {}) {
  return h(
    'button',
    { type: 'button', class: `set-row is-link ${danger ? 'is-danger' : ''}`, onClick },
    ic ? h('span', { class: `set-icon tone-${danger ? 'red' : tone}` }, icon(ic, { size: 18 })) : null,
    h('div', { class: 'set-label' }, h('span', null, label), sub ? h('small', null, sub) : null),
    icon('chevronRight', { size: 18, cls: 'set-chevron' }),
  );
}

function downloadBackup() {
  const json = JSON.stringify(store.exportData());
  const name = `lexio-backup-${todayKey()}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Backup exportiert', { icon: 'download' });
}

async function shareBackup() {
  const json = JSON.stringify(store.exportData());
  const file = new File([json], `lexio-backup-${todayKey()}.json`, { type: 'application/json' });
  try {
    await navigator.share({ files: [file], title: 'Lexio-Backup' });
  } catch (err) {
    if (err?.name !== 'AbortError') downloadBackup();
  }
}

function importBackup() {
  const input = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  document.body.append(input);
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      toast('Die Datei ist kein gültiges Backup.', { icon: 'alert', tone: 'danger' });
      return;
    }
    const when = data?.exportedAt ? new Date(data.exportedAt).toLocaleString('de-DE') : 'unbekannt';
    const ok = await dialog({
      title: 'Backup importieren?',
      message: `Dein aktueller Fortschritt wird durch das Backup vom ${when} ersetzt.`,
      icon: 'upload',
      actions: [{ label: 'Abbrechen', value: false, cancel: true }, { label: 'Importieren', value: true, variant: 'primary' }],
    });
    if (!ok) return;
    try {
      store.importData(data);
      syncCustomWords();
      applyTheme();
      toast('Backup importiert');
      router.refresh();
    } catch (err) {
      toast(err.message, { icon: 'alert', tone: 'danger' });
    }
  });
  input.click();
}

async function resetAll() {
  const ok = await dialog({
    title: 'Gesamten Fortschritt löschen?',
    message: 'XP, Serie, Lernstand aller Wörter, Erfolge und eigene Vokabeln werden gelöscht. Das kann nicht rückgängig gemacht werden. Exportiere vorher ein Backup, wenn du es behalten willst.',
    icon: 'alert',
    actions: [{ label: 'Abbrechen', value: false, cancel: true, variant: 'primary' }, { label: 'Alles löschen', value: true, variant: 'danger' }],
  });
  if (!ok) return;
  store.reset();
  location.hash = '#/home';
  location.reload();
}

/** Choose a specific English voice; "Automatisch" picks the best one for the selected accent. */
function voiceSelect(voices) {
  const st = s();
  const sorted = voices.slice().sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  const current = st.voice && sorted.some((v) => v.voiceURI === st.voice) ? st.voice : '';
  const select = h(
    'select',
    { class: 'set-select', 'aria-label': 'Englische Stimme' },
    h('option', { value: '', selected: current === '' }, 'Automatisch (beste für den Akzent)'),
    sorted.map((v) => h('option', { value: v.voiceURI, selected: v.voiceURI === current }, `${v.name.replace(/^Microsoft |^Google /, '')} · ${v.lang}`)),
  );
  select.addEventListener('change', () => {
    set('voice', select.value, { rerender: true });
    speak('This is how I will read words to you.');
  });
  return select;
}

const FX_LABEL = {
  petals: 'Fallende Kirschblüten, bei richtigen Antworten ein Blütenwirbel.',
  stars: 'Funkelnde Sterne und Sternschnuppen, am Lektionsende ein Sprung in den Hyperraum.',
  orbs: 'Langsam wandernde Leuchtwolken, Lichtringe bei richtigen Antworten.',
  pixels: 'Blinkender Pixelhimmel, Münzen bei richtigen Antworten.',
  dust: 'Schwebender Goldstaub, Funkeln bei richtigen Antworten.',
};

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function render() {
  const st = s();
  const design = currentDesign();
  const voices = englishVoices();

  const nameInput = h('input', { type: 'text', class: 'set-input', value: store.state.profile.name, placeholder: 'Optional', maxlength: 30, autocomplete: 'given-name', 'aria-label': 'Dein Name' });
  nameInput.addEventListener('change', () => {
    store.state.profile.name = nameInput.value.trim();
    store.save();
  });

  const rate = h('input', { type: 'range', min: '0.6', max: '1.2', step: '0.05', value: String(st.rate), class: 'range', 'aria-label': 'Sprechtempo' });
  const rateVal = h('span', { class: 'range-val' }, `${Math.round(st.rate * 100)} %`);
  rate.addEventListener('input', () => {
    rateVal.textContent = `${Math.round(Number(rate.value) * 100)} %`;
  });
  rate.addEventListener('change', () => {
    set('rate', Number(rate.value));
    speak('Practice makes perfect.');
  });

  const install = (() => {
    if (isStandalone()) return group('App', [rowItem('Installiert', h('span', { class: 'muted' }, 'Lexio läuft als App'), { ic: 'check', tone: 'green' })]);
    if (window.lexioInstallPrompt) {
      return group('App', [linkRow('Lexio installieren', async () => {
        const p = window.lexioInstallPrompt;
        window.lexioInstallPrompt = null;
        p.prompt();
        await p.userChoice.catch(() => {});
        router.refresh();
      }, { ic: 'download', tone: 'green', sub: 'Startet wie eine App, auch offline' })]);
    }
    return group('App', [rowItem('Zum Home-Bildschirm', h('span'), {
      ic: 'share', tone: 'green', stacked: true,
      sub: isIOS() ? 'Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Installiert bleibt dein Fortschritt dauerhaft gespeichert.' : 'Nutze im Browsermenü „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.',
    })]);
  })();

  const kb = Math.max(1, Math.round(store.bytes() / 1024));

  return h(
    'div',
    { class: 'page page-settings' },
    h('header', { class: 'page-head' }, h('h1', null, 'Einstellungen')),

    h('section', { class: 'group' },
      h('h2', { class: 'group-title' }, 'Design'),
      designPicker({ onChange: () => router.refresh() }),
      h('p', { class: 'group-foot' }, `Aktiv: ${design.name}. Fortschritt und Einstellungen bleiben beim Wechsel erhalten.`),
    ),

    group('Profil', [rowItem('Name', nameInput, { ic: 'user' })]),

    group('Lernen', [
      rowItem('Tagesziel', segmented([10, 20, 30, 50].map((v) => ({ value: v, label: `${v} XP` })), st.dailyGoal, (v) => set('dailyGoal', v), { label: 'Tagesziel' }), { ic: 'target', tone: 'yellow', stacked: true, sub: '10 Locker · 20 Normal · 30 Ernsthaft · 50 Intensiv' }),
      rowItem('Übungsrichtung', segmented([{ value: 'balanced', label: 'Ausgewogen' }, { value: 'en-de', label: 'EN → DE' }, { value: 'de-en', label: 'DE → EN' }], st.direction, (v) => set('direction', v), { label: 'Übungsrichtung' }), { ic: 'shuffle', tone: 'blue', stacked: true, sub: 'Welche Richtung häufiger geübt wird. Beide kommen immer vor.' }),
      rowItem('Tippfehler-Toleranz', segmented([{ value: 'strict', label: 'Streng' }, { value: 'normal', label: 'Normal' }, { value: 'lenient', label: 'Großzügig' }], st.tolerance, (v) => set('tolerance', v), { label: 'Tippfehler-Toleranz' }), { ic: 'keyboard', tone: 'indigo', stacked: true, sub: 'Kleine Tippfehler werden als richtig gewertet und angezeigt.' }),
    ]),

    missingEnglishVoice()
      ? h('section', { class: 'group' }, h('h2', { class: 'group-title' }, 'Englische Stimme fehlt'), h('div', { class: 'card voice-card' }, voiceHelp()))
      : null,

    group('Audio & Aussprache', [
      rowItem('Akzent', segmented([{ value: 'en-GB', label: 'Britisch' }, { value: 'en-US', label: 'Amerikanisch' }], st.accent, (v) => { set('accent', v, { rerender: true }); speak('Hello, nice to meet you.'); }, { label: 'Akzent' }), { ic: 'speaker', tone: 'teal', stacked: true }),
      recorded.count ? rowItem('Aussprache-Aufnahmen', h('span', { class: 'muted' }, `${fmt(recorded.count)} Aufnahmen`), { ic: 'speaker', tone: 'green', sub: 'Professionelle ElevenLabs-Stimme. Texte ohne Aufnahme liest die Gerätestimme vor.' }) : null,
      voices.length ? rowItem(recorded.count ? 'Ersatzstimme' : 'Stimme', voiceSelect(voices), { ic: 'wave', tone: 'teal', stacked: true, sub: `${voices.length} englische ${voices.length === 1 ? 'Stimme' : 'Stimmen'} auf diesem Gerät` }) : null,
      rowItem('Sprechtempo', h('div', { class: 'range-wrap' }, rate, rateVal), { ic: 'clock', tone: 'teal' }),
      rowItem('Automatisch vorlesen', toggle(st.autoplay, (v) => set('autoplay', v), { label: 'Automatisch vorlesen' }), { ic: 'speaker', tone: 'teal' }),
      rowItem('Hörübungen', toggle(st.listening && hasEnglishVoice(), (v) => set('listening', v), { label: 'Hörübungen', disabled: !hasEnglishVoice() }), { ic: 'ear', tone: 'teal', sub: hasEnglishVoice() ? null : 'Benötigt eine englische Stimme.' }),
      rowItem('Sprechübungen', toggle(st.speaking && stt.supported, (v) => set('speaking', v), { label: 'Sprechübungen', disabled: !stt.supported }), { ic: 'mic', tone: 'teal', sub: stt.supported ? 'Nutzt die Spracherkennung deines Browsers.' : 'Dein Browser unterstützt keine Spracherkennung.' }),
      hasEnglishVoice() ? linkRow('Stimme testen', () => speak('The quick brown fox jumps over the lazy dog.'), { ic: 'speaker', tone: 'teal', sub: `Aktuell: ${pickVoice()?.name || '–'}` }) : null,
    ], hasEnglishVoice() ? 'Auf dem iPhone klingen die Stimmen unter Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Englisch noch natürlicher, wenn du eine „Erweitert“-Stimme lädst.' : null),

    group('Feedback', [
      rowItem('Soundeffekte', toggle(st.sounds, (v) => set('sounds', v), { label: 'Soundeffekte' }), { ic: 'bolt', tone: 'yellow' }),
      rowItem('Vibration', toggle(st.haptics, (v) => set('haptics', v), { label: 'Vibration', disabled: !navigator.vibrate }), { ic: 'wave', tone: 'yellow', sub: navigator.vibrate ? null : 'Wird von diesem Gerät nicht unterstützt.' }),
    ]),

    group('Darstellung', [
      design.night ? rowItem('Tag oder Nacht', segmented([{ value: 'system', label: 'Wie Gerät' }, { value: 'light', label: 'Tag' }, { value: 'dark', label: 'Nacht' }], st.theme, (v) => set('theme', v, { theme: true }), { label: 'Tag oder Nacht' }), { ic: 'moon', tone: 'indigo', stacked: true, sub: `${design.name} gibt es auch als Nachtversion.` }) : null,
      rowItem('Hintergrund-Animation', toggle(st.ambient && !!design.fx, (v) => set('ambient', v, { theme: true }), { label: 'Hintergrund-Animation', disabled: !design.fx }), { ic: 'sparkle', tone: 'indigo', sub: design.fx ? FX_LABEL[design.fx] : 'Dieses Design kommt ohne Animation aus.' }),
      rowItem('Bewegung reduzieren', toggle(st.reduceMotion, (v) => set('reduceMotion', v, { theme: true }), { label: 'Bewegung reduzieren' }), { ic: 'eye', tone: 'indigo', sub: 'Weniger Animationen und kein Konfetti.' }),
    ]),

    install,

    group('Daten & Backup', [
      linkRow('Fortschritt exportieren', downloadBackup, { ic: 'download', tone: 'blue', sub: 'Als JSON-Datei sichern' }),
      navigator.canShare?.({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] }) ? linkRow('Backup teilen …', shareBackup, { ic: 'share', tone: 'blue', sub: 'Z. B. in iCloud Drive oder per AirDrop' }) : null,
      linkRow('Fortschritt importieren', importBackup, { ic: 'upload', tone: 'blue', sub: 'Backup-Datei auswählen' }),
      linkRow('Einstufungstest wiederholen', () => startPlacement({ onDone: () => router.go('path') }), { ic: 'cap', tone: 'blue' }),
      linkRow('Gesamten Fortschritt löschen', resetAll, { ic: 'trash', danger: true }),
    ], `Alles wird nur lokal in diesem Browser gespeichert (${fmt(kb)} KB). ${store.storageOk ? 'Automatisches Speichern ist aktiv.' : 'Achtung: Speichern ist derzeit nicht möglich – exportiere ein Backup.'}`),

    group('Über Lexio', [
      rowItem('Version', h('span', { class: 'muted' }, APP_VERSION), { ic: 'info', tone: 'muted' }),
      rowItem('Vokabeln', h('span', { class: 'muted' }, fmt(vocab.builtIn.length)), { ic: 'book', tone: 'muted' }),
    ], 'Kostenlos, ohne Werbung, ohne Konto und ohne Limits. Sprachausgabe und Spracherkennung nutzen die eingebauten Funktionen deines Geräts.'),
  );
}

// Capture the install prompt (Chrome/Edge/Android) for the settings button.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.lexioInstallPrompt = e;
});
