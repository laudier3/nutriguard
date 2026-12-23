// Service Worker NutriGuards — PWA + Web Push (VAPID)
//
// - Push: exibe notificação com título/corpo/url vindos do backend
// - Navegações: network-first (nunca serve HTML velho de cache), com
//   write-through das páginas visitadas — sem internet, o app reabre com a
//   última versão visitada em vez de cair direto na tela /offline
// - Shell offline: /offline, /login e /register pré-cacheados no install
//   (com seus assets versionados) — a tela de login abre sem conexão
// - Assets versionados do Next (_next/static): cache-first (imutáveis)
// - Dados de campo: GETs da API em network-first com fallback para o cache
//   local DO APARELHO (clientes, checklists e inspeções continuam visíveis
//   sem internet dentro da cozinha)
// - Logout: a página envia CLEAR_USER_CACHE e o worker apaga as páginas
//   autenticadas e os GETs de API deste aparelho (nada de dados do usuário
//   anterior fica legível offline para a próxima pessoa)
// - Background Sync / Periodic Background Sync: apenas revalidam recursos
//   estáticos NÃO sensíveis da própria origem (offline, ícones). Nunca
//   armazenam nem reenviam tokens/senhas/dados privados do usuário.

const CACHE = 'nutriguards-v6';
const PAGES = 'nutriguards-pages-v1';
const DATA_CACHE = 'nutriguards-data-v1';
const OFFLINE_URL = '/offline';
const SHELL_URLS = ['/login', '/register'];
const PRECACHE_MANIFEST = '/precache-manifest.json';

// ── Utilidades ──────────────────────────────────────────────────────────

/** Remove Set-Cookie antes de guardar no cache (header proibido na Cache API
 *  e nunca deve ser reaplicado ao reabrir uma página do cache). */
function sanitizeForCache(response) {
  const headers = new Headers();
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() !== 'set-cookie') headers.set(key, value);
  });
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Cacheia uma página HTML e os assets versionados que ela referencia
 *  (chunks do Next com hash do build atual). Falhas individuais não
 *  derrubam o install. */
async function cachePageWithAssets(cache, pagePath) {
  try {
    const response = await fetch(pagePath, { cache: 'no-store' });
    if (!response.ok || response.type !== 'basic') return;
    const html = await response.text();
    await cache.put(pagePath, response);

    const assetUrls = new Set();
    const patterns = [
      /src="(\/_next\/static\/[^"]+)"/g,
      /href="(\/_next\/static\/[^"]+)"/g,
      /src="(\/icons\/[^"]+)"/g,
      /href="(\/icons\/[^"]+)"/g,
    ];
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(html)) !== null) assetUrls.add(match[1]);
    }

    await Promise.allSettled(
      [...assetUrls].map((url) =>
        cache.add(new Request(new URL(url, self.location.origin))),
      ),
    );
  } catch {
    // página indisponível no install: segue sem ela
  }
}

// ── Mensagens da página ────────────────────────────────────────────────
self.addEventListener('message', (event) => {
  const data = event.data || {};

  // Fluxo "nova versão disponível" (service-worker-register.tsx)
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  // Logout: apaga páginas autenticadas e GETs de API deste aparelho
  if (data.type === 'CLEAR_USER_CACHE') {
    event.waitUntil(
      Promise.all([caches.delete(PAGES), caches.delete(DATA_CACHE)]).catch(
        () => {},
      ),
    );
  }
});

// ── Install: pré-cache do shell + estrutura do app ────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await Promise.allSettled([cache.addAll([OFFLINE_URL, '/icons/icon-192.png'])]);
      await cachePageWithAssets(cache, '/login');
      await cachePageWithAssets(cache, '/register');

      // Reteste 23/12: pré-cache da ESTRUTURA DO APP (manifest gerado no
      // build com todos os chunks JS/CSS). Cada asset é tentado à parte —
      // uma falha nunca derruba o install do worker.
      try {
        const res = await fetch(PRECACHE_MANIFEST, { cache: 'no-store' });
        if (res.ok) {
          const manifest = await res.json();
          const urls = (manifest?.urls || []).slice(0, 400);
          await Promise.allSettled(
            urls.map((u) =>
              cache.add(new Request(new URL(u, self.location.origin))),
            ),
          );
        }
      } catch {
        // manifest indisponível: segue só com o shell
      }

      await self.skipWaiting();
    }),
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

  // Navegações: network-first com write-through; offline → última versão
  // visitada da página (cache PAGES) → shell (/login, /register) → /offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok && response.type === 'basic') {
            const pages = await caches.open(PAGES);
            pages.put(request, sanitizeForCache(response.clone())).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const pages = await caches.open(PAGES);
          const fromPages = await pages.match(request);
          if (fromPages) return fromPages;

          const shell = await caches.open(CACHE);
          const fromShell = await shell.match(request);
          if (fromShell) return fromShell;

          return (await shell.match(OFFLINE_URL)) || new Response('Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }),
    );
    return;
  }

  // ── Dados de campo (item 2 dos diferenciais) ──────────────────────────
  // GETs da API: network-first com fallback para o cache local DO APARELHO.
  // Os dados ficam guardados somente neste dispositivo (Cache API local do
  // navegador) — clientes, checklists e inspeções continuam disponíveis sem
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
    // Avisa a página aberta para esvaziar a fila offline (armazenamento
    // local do navegador, gerenciado pela página — nunca pelo SW)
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
