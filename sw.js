// Service worker: precache the app shell and vocabulary, serve offline.
// Bump VERSION whenever files change so clients pick up the update.
const VERSION = 'lexio-v1.2.0';
// Web fonts of the designs: cached once, kept across app updates (cache first).
const FONT_CACHE = 'lexio-fonts-v1';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/base.css',
  'css/layout.css',
  'css/player.css',
  'css/designs.css',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/apple-touch-icon.png',
  'js/main.js',
  'js/router.js',
  'js/core/util.js',
  'js/core/store.js',
  'js/core/srs.js',
  'js/core/answer.js',
  'js/core/vocab.js',
  'js/core/path.js',
  'js/core/speech.js',
  'js/core/feedback.js',
  'js/core/learning.js',
  'js/core/session.js',
  'js/core/gamify.js',
  'js/ui/dom.js',
  'js/ui/icons.js',
  'js/ui/components.js',
  'js/ui/wordview.js',
  'js/ui/player.js',
  'js/ui/launch.js',
  'js/ui/shell.js',
  'js/ui/theme.js',
  'js/ui/designs.js',
  'js/ui/designpicker.js',
  'js/ui/fx.js',
  'js/ui/voicehelp.js',
  'js/exercises/index.js',
  'js/exercises/common.js',
  'js/exercises/choice.js',
  'js/exercises/typing.js',
  'js/exercises/match.js',
  'js/exercises/intro.js',
  'js/exercises/speak.js',
  'js/screens/home.js',
  'js/screens/path.js',
  'js/screens/sections.js',
  'js/screens/review.js',
  'js/screens/library.js',
  'js/screens/stats.js',
  'js/screens/achievements.js',
  'js/screens/settings.js',
  'js/screens/profile.js',
  'js/screens/onboarding.js',
  'data/b1.txt',
  'data/b2a.txt',
  'data/b2b.txt',
  'data/b2c.txt',
  'data/b2d.txt',
  'data/c1a.txt',
  'data/c1b.txt',
  'data/c1c.txt',
  'data/c1d.txt',
  'data/c2a.txt',
  'data/c2b.txt',
  'data/c2c.txt',
  'data/c2d.txt',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first with a short timeout (always fresh when online),
// cached copy as instant fallback when offline or on a slow connection.
const TIMEOUT_MS = 2500;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone()).catch(() => {});
        return res;
      }),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const key = req.mode === 'navigate' ? 'index.html' : req;
      const network = fetch(req, { cache: 'no-cache' })
        .then((res) => {
          // Only full responses can be cached (audio may arrive as 206 partial content).
          if (res.status === 200 && res.type === 'basic') cache.put(key, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => null);
      const timeout = new Promise((resolve) => setTimeout(() => resolve('timeout'), TIMEOUT_MS));
      const first = await Promise.race([network, timeout]);
      if (first && first !== 'timeout') return first;
      const cached = await cache.match(key, { ignoreSearch: true });
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const late = await network;
      return late || new Response('Offline', { status: 503, statusText: 'Offline' });
    }),
  );
});
