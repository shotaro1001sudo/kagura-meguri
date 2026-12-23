/* 客席で開くページ(/program/)だけの Service Worker。ほかのページには関わらない。
   いつも新しいものを先に取りに行き、3秒待っても届かない・つながらないときだけ、保存してあるページを出す。
   やめるときは、このファイルの中身を self.registration.unregister() に替えて公開する(ファイルは消さない) */
const CACHE = 'kagura-program-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  ev.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(req, { ignoreSearch: true, ignoreVary: true });
    if (!saved) return fetch(req);
    const fresh = fetch(req).then((res) => (res.ok ? res : saved));
    fresh.catch(() => {});
    return Promise.race([fresh, new Promise((done) => setTimeout(done, 3000, saved))]).catch(() => saved);
  })());
});
