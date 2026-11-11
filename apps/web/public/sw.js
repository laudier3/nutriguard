// Service Worker NutriGuards — PWA + Web Push (VAPID)
//
// - Push: exibe notificação com título/corpo/url vindos do backend
// - Navegações: network-first (nunca serve HTML velho de cache)
// - Assets versionados do Next (_next/static): cache-first (imutáveis)
// - Offline: página /offline pré-cacheada no install

const CACHE = 'nutriguards-v3';
const OFFLINE_URL = '/offline';

// ── Mensagens da página ────────────────────────────────────────────────
// O registro envia { type: 'SKIP_WAITING' } quando o usuário aceita
// atualizar para a nova versão (fluxo "nova versão disponível").
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ── Install: pré-cache da página offline ────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, '/icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  );
});

// ── Activate: limpa caches de versões antigas ───────────────────────────
// Remove SOMENTE caches do próprio NutriGuards (prefixo "nutriguards-").
// Caches de outras aplicações servidas na mesma origem ficam intactos.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('nutriguards-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// ── Push: o backend envia { title, body, url, tag } ─────────────────────
self.addEventListener('push', (event) => {
  let payload = { title: 'NutriGuards', body: '', url: '/' };
  try {
    payload = { ...payload, ...(event.data ? event.data.json() : {}) };
  } catch {
    // payload vazio ou não-JSON: usa os padrões acima
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag || 'nutriguards',
      data: { url: payload.url || '/' },
    }),
  );
});

// ── Clique: foca janela aberta ou abre a url da notificação ─────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '/';

  // Só navega para rotas da própria aplicação — nunca abre domínio externo
  // a partir do payload da notificação.
  let url = '/';
  try {
    const parsed = new URL(raw, self.location.origin);
    if (parsed.origin === self.location.origin) {
      url = parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // payload malformado: mantém '/'
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) {
            client.navigate(url);
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});

// ── Fetch ───────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Assets estáticos/versionados: cache-first com atualização em background
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
    return;
  }

  // Navegações: network-first; offline → página de fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(request);
        return cached || caches.match(OFFLINE_URL);
      }),
    );
  }
});
