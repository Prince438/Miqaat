// Keeps a copy of the dashboard so it opens and runs offline. The version changes with every build so updates arrive.
const CACHE = 'miqaat-app-20261221060207';
const FILES = [
  "./",
  "app.js",
  "content.js","newmonth.js","inapp.js",
  "fonts/amiri-latin-400-italic.woff2",
  "fonts/amiri-latin-400-normal.woff2",
  "fonts/amiri-quran-arabic-400-normal.woff2",
  "fonts/el-messiri-arabic-400-normal.woff2",
  "fonts/el-messiri-arabic-600-normal.woff2",
  "fonts/el-messiri-latin-400-normal.woff2",
  "fonts/el-messiri-latin-500-normal.woff2",
  "fonts/el-messiri-latin-600-normal.woff2",
  "fonts/el-messiri-latin-700-normal.woff2",
  "i18n/ar.js",
  "i18n/bn.js",
  "i18n/fr.js",
  "i18n/id.js",
  "i18n/ja.js",
  "i18n/ms.js",
  "i18n/ru.js",
  "i18n/tr.js",
  "i18n/ur.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/preview.webp",
  "icons/preview2.webp",
  "index.html",
  "lang.js",
  "manifest.webmanifest",
  "presets/alhambra-arches.webp",
  "presets/andalus-arches.webp",
  "presets/emerald-arches.webp",
  "presets/emerald-astrolabe.webp",
  "presets/iznik-arabic.webp",
  "presets/iznik-pillars.webp",
  "presets/kiswah-countdown.webp",
  "presets/kiswah-mihrab.webp",
  "presets/madinah-arches.webp",
  "presets/madinah-digital.webp",
  "presets/midnight-analogue.webp",
  "presets/midnight-pillars.webp",
  "presets/parchment-astrolabe.webp",
  "presets/parchment-timeline.webp",
  "presets/plum-arabic.webp",
  "presets/plum-pillars.webp",
  "presets/sahara-mihrab.webp",
  "presets/sahara-pillars.webp",
  "presets/samarkand-horizon.webp",
  "presets/samarkand-timeline.webp",
  "styles.css",
  "vendor/adhan.umd.min.js",
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Network first, so a new version shows as soon as there is internet; the saved copy is used when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || new URL(e.request.url).pathname.startsWith('/_vercel/')) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || caches.match('./'))));
});
