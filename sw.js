// Offline shell for the phone app. Quiz questions are cached by the app itself after sign-in.
const VERSION = 'mq-mybfxakq';
const SCOPE = self.registration.scope;
const u = p => new URL(p, SCOPE).href;
const SHELL = ['', 'index.html', 'config.js', 'css/app.css', 'js/common.js', 'js/static-api.js', 'js/student.js', 'js/inflate.js', 'fonts/KhAngThearaMSPlus.ttf',
  'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'manifest.webmanifest', 'data/site.json'].map(u);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(x => c.add(x).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const put = (req, res) => { if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; };

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  if (sameOrigin && url.pathname.includes('/api/')) return; // dynamic mode: straight to the network
  if (sameOrigin && /\/files\/[^/]+$/.test(url.pathname)) return; // study files (can be large): never stored in the phone cache
  if (sameOrigin && /\.(mp4|webm)$/.test(url.pathname)) return; // videos: streamed, never stored in the phone cache
  // fonts and pictures never change: cache first
  if (isFont || /\.(ttf|woff2?|png|jpe?g|webp|gif|svg)$/.test(url.pathname)) { e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => put(req, res)))); return; }
  // pages, scripts, styles and data: network first so updates arrive, saved copy when offline
  e.respondWith(fetch(req).then(res => put(req, res)).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match(u('index.html')))));
});
