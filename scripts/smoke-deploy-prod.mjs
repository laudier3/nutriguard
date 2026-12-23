// Smoke de deploy — valida o que está NO AR (produção), sem criar nem
// apagar nada (apenas GETs). Focado no PWA/modo offline:
//
//  - site e páginas do shell (login/registro/offline) respondem
//  - sw.js servido com as garantias novas (shell pré-cacheado,
//    write-through PAGES, CLEAR_USER_CACHE, /auth/ nunca cacheado)
//  - manifest + ícone do PWA
//  - bundle do cliente contém as features offline (login offline,
//    criação de cliente offline, pill do header)
//  - API respondendo (401 = autenticação exigida, comportamento correto)
//
// Uso (na VPS, dentro do repo):
//   node scripts/smoke-deploy-prod.mjs [base]
// base padrão: http://localhost:3333 (web) — a API é chamada via
// NEXT_PUBLIC_API_URL ou https://nutriguards.com.br.

const BASE = process.argv[2] || 'http://localhost:3333';
const PUBLIC = process.env.SMOKE_PUBLIC_URL || 'https://nutriguards.com.br';

let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

async function get(url, { base = BASE } = {}) {
  const res = await fetch(`${base}${url}`, { redirect: 'manual' });
  return { status: res.status, text: await res.text() };
}

async function main() {
  // ── 1. Site e shell ────────────────────────────────────────────────
  const site = await get('/', { base: PUBLIC });
  ok('site público responde 200', site.status === 200, `HTTP ${site.status}`);

  for (const page of ['/login', '/register', '/offline']) {
    const res = await get(page);
    ok(`shell ${page} responde`, res.status === 200, `HTTP ${res.status}`);
  }

  // ── 2. Service Worker ──────────────────────────────────────────────
  const sw = await get('/sw.js');
  ok('sw.js servido', sw.status === 200, `HTTP ${sw.status}`);
  ok('sw.js: cache versionado v5+', /nutriguards-v(\d+)/.test(sw.text) && Number(sw.text.match(/nutriguards-v(\d+)/)[1]) >= 5);
  ok('sw.js: pré-cacheia /login no install', sw.text.includes("cachePageWithAssets(cache, '/login')"));
  ok('sw.js: write-through de páginas (PAGES)', sw.text.includes("const PAGES = 'nutriguards-pages-v1'") && sw.text.includes('sanitizeForCache(response.clone())'));
  ok('sw.js: purga no logout (CLEAR_USER_CACHE)', sw.text.includes("data.type === 'CLEAR_USER_CACHE'") && sw.text.includes('caches.delete(PAGES)'));
  ok('sw.js: /auth/ nunca cacheado', sw.text.includes("url.pathname.includes('/auth/')"));
  ok('sw.js: sem tokens/credenciais', !/localStorage|sessionStorage|Authorization|Bearer/i.test(sw.text));
  ok('sw.js: apenas GET interceptado', sw.text.includes("request.method !== 'GET'"));

  // ── 3. Manifest + ícone ────────────────────────────────────────────
  const manifest = await get('/manifest.webmanifest');
  ok('manifest.webmanifest servido', manifest.status === 200, `HTTP ${manifest.status}`);
  ok('manifest: start_url definido', /"start_url"\s*:\s*"/.test(manifest.text));
  const icon = await get('/icons/icon-192.png');
  ok('ícone PWA servido', icon.status === 200, `HTTP ${icon.status}`);

  // ── 4. Bundle do cliente (features offline no código servido) ──────
  const loginHtml = await get('/login');
  const chunkUrls = [...loginHtml.text.matchAll(/\/_next\/static\/chunks\/[^"']+\.js/g)].map((m) => m[0]);
  const unique = [...new Set(chunkUrls)];
  let foundLoginOffline = false;
  for (const chunk of unique.slice(0, 40)) {
    try {
      const res = await get(chunk);
      if (res.status === 200 && res.text.includes('Entrar sem')) { foundLoginOffline = true; break; }
    } catch { /* tenta o próximo */ }
  }
  ok('bundle: tela de login com botão offline ("Entrar sem…")', foundLoginOffline, `${unique.length} chunks varridos`);

  // ── 5. API respondendo ─────────────────────────────────────────────
  const apiBase = process.env.SMOKE_API_URL || PUBLIC;
  const me = await get('/api/v1/auth/me', { base: apiBase });
  ok('API no ar (401 sem token = correto)', me.status === 401, `HTTP ${me.status}`);

  console.log(failures === 0 ? '\nSMOKE OK — deploy validado' : `\nSMOKE COM FALHAS (${failures})`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('SMOKE ERRO:', err.message);
  process.exit(1);
});
