const CACHE_NAME = 'inventario-cache-v1';
const ASSETS = ['/', '/index.html', '/app.js', '/styles.css'];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)));
    self.skipWaiting();
});

self.addEventListener('fetch', e => {
    e.respondWith(
        caches.match(e.request).then(r => r || fetch(e.request))
    );
});

const CACHE_NAME = 'inventario-shell-v1';
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/styles.css',
    '/app.js',
    '/db.js',
    '/manifest.json',
    '/icon-192.png',
    '/icon-512.png'
];

// Instalación: cachea el "app shell"
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
    );
    self.skipWaiting();
});

// Activación: limpia cachés antiguas
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.map(k => (k !== CACHE_NAME ? caches.delete(k) : null)))
        )
    );
    self.clients.claim();
});

// Fetch: estrategia mixta
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Para llamadas a tu API (datos dinámicos) -> Network first
    if (url.pathname.startsWith('/api/') || url.pathname.endsWith('.json')) {
        event.respondWith(
            fetch(event.request)
            .then(resp => {
                // opcional: clonar y cachear respuesta dinámica
                const copy = resp.clone();
                caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
                return resp;
            })
            .catch(() => caches.match(event.request))
        );
        return;
    }

    // Para assets estáticos -> Stale-While-Revalidate
    event.respondWith(
        caches.match(event.request).then(cached => {
            const networkFetch = fetch(event.request).then(networkResp => {
                caches.open(CACHE_NAME).then(cache => cache.put(event.request, networkResp.clone()));
                return networkResp;
            }).catch(() => null);
            return cached || networkFetch;
        })
    );
});