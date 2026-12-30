const CACHE = 'kibi-708f9e5424';
const EXTRAS = ['manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'favicon-32.png'];
// Fresh copies on install (skip the browser's HTTP cache, or an old index.html can sneak back in). The app page is over
// 1 MB even when compressed, and an update is lost if the app is closed before the install ends: so download the page once
// (it is saved under both of its names), and never let a missing icon stop an update.
self.addEventListener('install', e => { e.waitUntil((async () => {
  const c = await caches.open(CACHE), fresh = f => new Request(f, {cache:'reload'});
  const page = await fetch(fresh('./')); if (!page.ok) throw new Error('page ' + page.status);
  await Promise.all([c.put('./', page.clone()), c.put('index.html', page)]);
  self.skipWaiting();   // not awaited: it only settles once this worker is active
  await Promise.allSettled(EXTRAS.map(f => c.add(fresh(f))));
})()); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kibi-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const keep = (req, res) => { if (res.ok && new URL(req.url).origin === location.origin){ const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; };
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (/\/(news|version|news\/\d{4}-\d\d)\.json$/.test(url.pathname)) return;   // news always comes from the network; the app keeps its own copy (older months in the cache 'mq-news-archive')
  // Opening the app: try the network first (a quick "not changed" check when nothing is new), so the newest version
  // shows up without closing and reopening. Offline or slow (over 4 s): use the saved copy.
  if (e.request.mode === 'navigate' || url.pathname.endsWith('/index.html')){
    const net = fetch(e.request, {cache:'no-cache'}).then(r => r.ok ? keep(e.request, r) : Promise.reject(r));
    const slow = new Promise(res => setTimeout(res, 4000)).then(() => caches.match(e.request, {ignoreSearch:true}));
    e.respondWith(Promise.race([net.catch(() => null), slow]).then(r => r || net).catch(() => null)
      .then(r => r || caches.match(e.request, {ignoreSearch:true})).then(r => r || caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request, {ignoreSearch:true}).then(r => r || fetch(e.request).then(res => keep(e.request, res))).catch(() => caches.match('index.html')));
});
