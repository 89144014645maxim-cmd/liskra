// Offline play and instant return visits. The page is asked from the network first, so a new
// release shows up at once; hashed files and voice clips never change and come from the cache.
const SHELL_CACHE = 'liskra-__VERSION__';
const VOICE_CACHE = 'liskra-__VOICE__';
const SHELL = __SHELL__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('liskra-') && k !== SHELL_CACHE && k !== VOICE_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function keep(name, request) {
  const cache = await caches.open(name);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.status === 200) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request)
      .then((res) => {
        if (res.ok) caches.open(SHELL_CACHE).then((c) => c.put('./', res));
        return res.clone();
      })
      .catch(() => caches.match('./')));
  } else if (url.pathname.includes('/__VOICE__/')) e.respondWith(keep(VOICE_CACHE, e.request));
  else if (url.pathname.includes('/assets/')) e.respondWith(keep(SHELL_CACHE, e.request));
});
