const version = "22d0b036dd69cc45";
const assets = ["assets/barlow-condensed-latin-700-normal-Dmwat-ge.woff","assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2","assets/barlow-condensed-latin-800-italic-B5BpsPSY.woff","assets/barlow-condensed-latin-800-italic-Cnej2eWp.woff2","assets/index-Ci69Zmkz.css","assets/index-D6aCqLlf.js","assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2","assets/manrope-greek-wght-normal-DYTlBpHj.woff2","assets/manrope-latin-ext-wght-normal-C-cYlMBm.woff2","assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2","assets/manrope-vietnamese-wght-normal-CYN2vEce.woff2","assets/pdf-BO5B9IB9.js","icon-192.png","icon-512.png","index.html","licenses.txt","manifest.webmanifest"];
// The production build supplies the version and the exact list of public files.
const prefix = `sideline:${self.registration.scope}:`
const cacheName = prefix + version

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    // Never pair a cached index.html from an earlier release with the new hashed bundles.
    try {
      await cache.addAll(assets.map(file => new Request(file, { cache: 'reload' })))
    } catch (error) {
      // A failed install must not displace the last usable cache on the next update.
      if (!(await cache.keys()).length) await caches.delete(cacheName)
      throw error
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
    // An open match may still need the previous version's lazy PDF module.
    await Promise.all(old.slice(0, -1).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  // Use the same URL-only keys as addAll; module loads may send extra Origin headers.
  const key = request.mode === 'navigate' ? 'index.html' : request.url
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const current = await cache.match(key)
    if (current) return current
    if (request.url.startsWith(`${self.registration.scope}assets/`)) {
      const previous = (await caches.keys()).find(name => name.startsWith(prefix) && name !== cacheName)
      if (previous) {
        const saved = await caches.match(key, { cacheName: previous })
        if (saved) return saved
      }
    }
    return fetch(request)
  })())
})
