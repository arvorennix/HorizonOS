/* HorizonOS V1 — offline cache-first Service Worker */
const CACHE_NAME = 'horizon-os-shell-v12';
const DATA_CACHE = 'horizon-os-data-v10';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/m3-tokens.css',
  './css/glass-m3.css',
  './css/faces.css',
  './css/apps.css',
  './css/shell.css',
  './css/weather.css',
  './css/news.css',
  './css/games.css',
  './css/devkit.css',
  './css/clock.css',
  './css/tips.css',
  './css/widget-board.css',
  './css/settings.css',
  './js/theme-engine.js',
  './js/rotation-engine.js',
  './js/faces.js',
  './js/sensors.js',
  './js/sound-fx.js',
  './js/dictionary.js',
  './js/app.js',
  './apps/shared.js',
  './apps/registry.js',
  './apps/m3-slider.js',
  './apps/app-store/app.js',
  './apps/calendar/app.js',
  './apps/camera/app.js',
  './apps/clock/app.js',
  './apps/customizer/app.js',
  './apps/dev-kit/app.js',
  './apps/game-center/app.js',
  './apps/games/app.js',
  './apps/home/app.js',
  './apps/music/app.js',
  './apps/news/app.js',
  './apps/notes/app.js',
  './apps/photos/app.js',
  './apps/picture-frame/app.js',
  './apps/reminders/app.js',
  './apps/return/app.js',
  './apps/settings/app.js',
  './apps/tips/app.js',
  './apps/weather/app.js',
  './apps/widget-board/app.js',
  './apps/icons/app-store.png',
  './apps/icons/launchpad.png',
  './apps/icons/calendar.png',
  './apps/icons/camera.png',
  './apps/icons/clock.png',
  './apps/icons/customizer.png',
  './apps/icons/dev-kit.png',
  './apps/icons/game-center.png',
  './apps/icons/games.png',
  './apps/icons/home.png',
  './apps/icons/music.png',
  './apps/icons/news.png',
  './apps/icons/notes.png',
  './apps/icons/photos.png',
  './apps/icons/picture-frame.png',
  './apps/icons/reminders.png',
  './apps/icons/return.png',
  './apps/icons/settings.png',
  './apps/icons/tips.png',
  './apps/icons/weather.png',
  './apps/icons/widget-board.png',
  './assets/art/aurora.svg',
  './assets/art/dusk.svg',
  './assets/art/coast.svg',
  './assets/art/cover-drift.svg',
  './assets/art/cover-rain.svg',
  './assets/art/cover-ember.svg',
  './assets/art/cover-tide.svg',
  './assets/weather/clear-day.png',
  './assets/weather/clear-night.png',
  './assets/weather/cloudy.png',
  './assets/weather/rain.png',
  './assets/weather/snow.png',
  './assets/weather/storm.png',
  './sounds/Notifications/Brilliant.wav',
  './sounds/Notifications/Cheer.wav',
  './sounds/Notifications/Flutter.wav',
  './sounds/Notifications/Globe.wav',
  './sounds/Notifications/Moment.wav',
  './sounds/Notifications/Quad.wav',
  './sounds/Notifications/Resonate.wav',
  './sounds/Notifications/Scoop.wav',
  './sounds/Notifications/Timekeeper.wav',
  './sounds/Notifications/Tinker.wav',
  './sounds/Ringtones/Focus.wav',
  './sounds/Ringtones/Jingle.wav',
  './sounds/Ringtones/Nighthawk.wav',
  './sounds/Ringtones/Pebbles.wav',
  './sounds/Ringtones/Rattle.wav',
  './sounds/Ringtones/Transmit.wav',
  './sounds/Ringtones/Twirl.wav',
  './sounds/Ringtones/Windup.wav',
  './sounds/Ringtones/Wonder.wav',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

const DATA_HOSTS = new Set([
  'api.open-meteo.com',
  'air-quality-api.open-meteo.com',
  'api.rss2json.com',
  'ok.surf',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  // Cross-origin requests.
  if (url.origin !== self.location.origin) {
    // Weather, air quality and news APIs: network first, fall back to the last good response.
    if (DATA_HOSTS.has(url.hostname)) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(DATA_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(async () => {
            const cached = await caches.match(request);
            if (cached) return cached;
            return new Response(JSON.stringify({ error: 'offline' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' }
            });
          })
      );
      return;
    }

    // Google Fonts: cache-first so typography survives offline reloads.
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      event.respondWith(
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((response) => {
              if (response && (response.ok || response.type === 'opaque')) {
                const copy = response.clone();
                caches.open(DATA_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
              }
              return response;
            })
            .catch(() => cached || Response.error());
        })
      );
    }
    return;
  }

  // App navigations: cache-first index.html, refreshed quietly in the background.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached || caches.match('./'));
        return cached || network;
      })
    );
    return;
  }

  // Same-origin assets: cache-first.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached || Response.error());
    })
  );
});
