// service worker تطبيق العمال — بيخلي التطبيق يتنزّل على الموبايل ويفتح بسرعة
// قاعدة مهمة: ملفات الكود (js/css) والصفحة بتتجاب من النت الأول عشان محدش يعلق على نسخة قديمة.
const CACHE = 'elawdy-workers-v38';
const ASSETS = [
  './', './index.html', './style.css?v=37', './logo.png', './manifest.json',
  './icon-192.png', './icon-512.png',
  './app.js?v=37', './store.js?v=37', './util.js?v=37', './firebase-config.js?v=37'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((a) => c.add(a).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(req, res) {
  try {
    if (res && res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
  } catch (e) { /* ignore */ }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isCode = req.destination === 'script' || req.destination === 'style'
    || /\.(js|css)$/.test(url.pathname);

  // الصفحة والكود: من النت الأول، والكاش بس لو النت واقع
  if (req.mode === 'navigate' || isCode) {
    e.respondWith(
      fetch(req).then((res) => { putInCache(req, res); return res; })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // صور وخطوط: من الكاش الأول
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => { putInCache(req, res); return res; }))
  );
});
