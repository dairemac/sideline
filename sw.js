const version = "da3aac5cee9d94f9";
const assets = ["assets/barlow-condensed-latin-700-normal-Dmwat-ge.woff","assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2","assets/barlow-condensed-latin-800-italic-B5BpsPSY.woff","assets/barlow-condensed-latin-800-italic-Cnej2eWp.woff2","assets/index-B5Sug3Am.css","assets/index-BrI8929A.js","assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2","assets/manrope-greek-wght-normal-DYTlBpHj.woff2","assets/manrope-latin-ext-wght-normal-C-cYlMBm.woff2","assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2","assets/manrope-vietnamese-wght-normal-CYN2vEce.woff2","assets/pdf-DQ6EvJ9T.js","icon-192.png","icon-512.png","index.html","licenses.txt","manifest.webmanifest"];
// The production build supplies the version and the exact list of public files.
const prefix = `sideline:${self.registration.scope}:`
const cacheName = prefix + version

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
    await Promise.all(old.map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  // Use the same URL-only keys as addAll; module loads may send extra Origin headers.
  const key = request.mode === 'navigate' ? 'index.html' : request.url
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(request)))
})
