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
