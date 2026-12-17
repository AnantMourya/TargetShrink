// The build prepends the list of public assets. Cache only those paths on explicit request.
const cacheName = 'targetcompress-tools-v1';
const encoder = '/ffmpeg-core.wasm';
const eligible = new Set([...publicPaths, encoder]);

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !eligible.has(url.pathname))
    return;
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
        return (await caches.match(url.pathname, { cacheName })) || response;
      } catch (error) {
        const cached = await caches.match(url.pathname, { cacheName });
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});

let saving = false;
self.addEventListener('message', (event) => {
  const reply = event.ports[0];
  if (!reply || event.data?.action !== 'saveTools') return;
  if (saving)
    return reply.postMessage({ error: 'Another tab is saving tools. Try again when it finishes.' });
  saving = true;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(cacheName);
        const list = event.data.video ? [...publicPaths, encoder] : publicPaths;
        // addAll discards a partial batch if a download fails.
        await cache.addAll(
          list.map((path) => new Request(new URL(path, self.location.origin), { cache: 'reload' })),
        );
        if (!event.data.video) await cache.delete(encoder);
        reply.postMessage({ saved: true });
      } catch {
        reply.postMessage({
          error: 'Saving failed. Check your connection and available storage, then retry.',
        });
      } finally {
        saving = false;
      }
    })(),
  );
});
