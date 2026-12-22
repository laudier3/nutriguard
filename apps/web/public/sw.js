// Service Worker NutriGuards — PWA + Web Push (VAPID)
//
// - Push: exibe notificação com título/corpo/url vindos do backend
// - Navegações: network-first (nunca serve HTML velho de cache)
// - Assets versionados do Next (_next/static): cache-first (imutáveis)
// - Offline: página /offline pré-cacheada no install
// - Background Sync / Periodic Background Sync: apenas revalidam recursos
//   estáticos NÃO sensíveis da própria origem (offline, ícones). Nunca
//   armazenam nem reenviam tokens/senhas/dados privados do usuário.

const CACHE = 'nutriguards-v4';
const DATA_CACHE = 'nutriguards-data-v1';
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
    return;
  }

  // ── Dados de campo (item 2 dos diferenciais) ──────────────────────────
  // GETs da API: network-first com fallback para o cache local DO APARELHO.
  // Os dados ficam guardados somente neste dispositivo (IndexedDB/Cache API
  // locais) — clientes, checklists e inspeções continuam disponíveis sem
  // internet dentro da cozinha. Nada é armazenado em servidor alheio.
  if (url.pathname.startsWith('/api/') && request.method === 'GET') {
    // Exclui rotas de autenticação (nunca cacheia tokens/sessões)
    if (url.pathname.includes('/auth/')) return;
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(JSON.stringify({ offline: true, message: 'Sem conexão' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }),
    );
  }
});

// ── Revalidação compartilhada (Sync e Periodic Sync) ────────────────────
// Lista fechada de recursos públicos da PRÓPRIA origem — nada de API,
// nada de credenciais, nada de dados do usuário. A revalidação mantém o
// app shell utilizável offline.
const REVALIDATE_URLS = [OFFLINE_URL, '/icons/icon-192.png'];

function revalidateShell() {
  return Promise.all(
    REVALIDATE_URLS.map((path) =>
      fetch(path, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) {
            return caches.open(CACHE).then((cache) => cache.put(path, response));
          }
        })
        .catch(() => {}),
    ),
  );
}

// ── Background Sync ─────────────────────────────────────────────────────
// Disparado pelo navegador quando a conectividade volta (SyncManager).
// A página registra com registerBackgroundSync('nutriguards-revalidate')
// ou 'nutriguards-sync' (fila de respostas offline).
self.addEventListener('sync', (event) => {
  if (event.tag === 'nutriguards-sync') {
    // Avisa a página aberta para esvaziar a fila offline (IndexedDB)
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window' })
        .then((clients) => clients.forEach((client) => client.postMessage({ type: 'SYNC_REQUESTED', tag: event.tag })))
        .catch(() => {}),
    );
    return;
  }
  if (event.tag !== 'nutriguards-revalidate') return;
  event.waitUntil(
    revalidateShell()
      .then(() =>
        self.clients
          .matchAll({ type: 'window' })
          .then((clients) => clients.forEach((client) => client.postMessage({ type: 'SYNC_COMPLETED', tag: event.tag }))),
      )
      .catch(() => {}),
  );
});

// ── Periodic Background Sync ────────────────────────────────────────────
// Atualização periódica (minInterval definido na página; exige permissão
// concedida pelo usuário no momento da instalação — respeitamos a recusa).
self.addEventListener('periodicsync', (event) => {
  if (event.tag !== 'nutriguards-refresh') return;
  event.waitUntil(revalidateShell().catch(() => {}));
});
