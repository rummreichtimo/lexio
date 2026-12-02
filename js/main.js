// Entry point: load state and vocabulary, mount the shell, start routing.
import { store } from './core/store.js';
import { loadVocab, vocab } from './core/vocab.js';
import { buildPath } from './core/path.js';
import { initSpeech, loadRecordedAudio } from './core/speech.js';
import { ensureQuests } from './core/gamify.js';
import { mountShell, refreshChrome } from './ui/shell.js';
import { applyTheme } from './ui/theme.js';
import { router } from './router.js';
import { showOnboarding } from './screens/onboarding.js';
import { h } from './ui/dom.js';
import { toast } from './ui/components.js';
import { isPlaying } from './ui/player.js';
import { todayKey } from './core/util.js';

async function boot() {
  store.load();
  applyTheme();
  initSpeech();
  loadRecordedAudio();
  const app = document.getElementById('app');
  try {
    await loadVocab();
  } catch (err) {
    app.replaceChildren(
      h('div', { class: 'boot-error' },
        h('h1', null, 'Lexio konnte nicht starten'),
        h('p', null, err.message),
        h('p', null, 'Öffne die App über einen Webserver (z. B. „node server.mjs“) und nicht direkt als Datei.'),
      ),
    );
    return;
  }
  buildPath();
  ensureQuests();
  mountShell(app);
  router.start();
  document.documentElement.classList.add('is-ready');

  if (!store.state.profile.onboarded) showOnboarding();

  // Refresh after a session and when the day changes while the app stays open.
  window.addEventListener('lexio:session-end', () => router.refresh());
  let day = todayKey();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (todayKey() !== day) {
      day = todayKey();
      ensureQuests();
      router.refresh();
    } else refreshChrome();
  });
  // Never read English with a non-English voice: explain once and point to the fix.
  window.addEventListener('lexio:no-english-voice', () => {
    toast('Keine englische Stimme installiert – Vorlesen ist pausiert. Anleitung: Einstellungen → Englische Stimme fehlt.', { icon: 'alert', tone: 'danger', duration: 7000 });
  });
  // The voice list can arrive after the first render: update screens that depend on it.
  window.addEventListener('lexio:voices', () => {
    const route = router.parse().name;
    if (!isPlaying() && (route === 'settings' || route === 'home' || route === 'review')) router.refresh();
  });
  store.subscribe((reason) => {
    if (reason === 'storage-error') toast('Speichern fehlgeschlagen – exportiere deinen Fortschritt als Backup.', { icon: 'alert', tone: 'danger', duration: 5000 });
  });

  registerServiceWorker();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  window.lexio = { store, vocab }; // handy for debugging in the console
}

function registerServiceWorker() {
  // Embedded copies (e.g. the claude.ai link) run without a service worker.
  if (window.LEXIO_EMBED || !('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker
    .register('sw.js')
    .then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            toast('Update installiert – beim nächsten Start aktiv.', { icon: 'sparkle' });
          }
        });
      });
    })
    .catch(() => {});
}

boot();
