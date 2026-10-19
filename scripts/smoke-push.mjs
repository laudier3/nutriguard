// Smoke test HTTP — Web Push (fase 4): chave VAPID, inscrição/remoção de
// dispositivo, validação de endpoint e idempotência da re-inscrição.
//
// Uso (com a API local rodando):
//   node scripts/smoke-push.mjs
// Requisitos: API em http://localhost:3001 (apps/api) e admin do seed
// (admin@nutriguards.com.br / Admin@123). Limpa a inscrição criada ao final
// e as sessões do admin (plano FREE tem limite de 5 sessões simultâneas).

const BASE = 'http://localhost:3001/api/v1';
const ENDPOINT = `https://push.example.com/smoke/${Date.now()}`;
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : null;
  return { status: res.status, data };
}

// ── 1. Login do admin do seed (sessões antigas limpas abaixo) ────────────
const login = await api('POST', '/auth/login', { body: { email: 'admin@nutriguards.com.br', password: 'Admin@123' } });
ok('login admin', login.status === 200 || login.status === 201, `status ${login.status}`);
const token = login.data?.accessToken ?? login.data?.token ?? login.data?.access_token;
ok('token presente', !!token);
if (!token) { console.log('Abortando: sem token (se for 403 de sessões, rode a limpeza manual)'); process.exit(1); }

// ── 2. Chave pública VAPID ────────────────────────────────────────────────
const vapid = await api('GET', '/push/vapid-public-key', { token });
ok('vapid-public-key 200', vapid.status === 200, `status ${vapid.status}`);
ok('chave pública base64url', /^[A-Za-z0-9_-]+$/.test(vapid.data?.publicKey ?? ''), vapid.data?.publicKey?.slice(0, 20));

// ── 3. Inscrição de dispositivo ───────────────────────────────────────────
const keys = { p256dh: 'cHViS2V5', auth: 'YXV0aEtleQ' };
const sub = await api('POST', '/push/subscriptions', { token, body: { endpoint: ENDPOINT, keys } });
ok('inscrever dispositivo 201', sub.status === 201, `status ${sub.status}`);

const list = await api('GET', '/push/subscriptions', { token });
ok('dispositivo listado', (list.data ?? []).some((s) => s.endpoint === ENDPOINT), `${list.data?.length} inscrição(ões)`);

// re-inscrição do MESMO endpoint não duplica
await api('POST', '/push/subscriptions', { token, body: { endpoint: ENDPOINT, keys: { p256dh: 'bm92bw', auth: 'YXV0aA' } } });
const listAfter = await api('GET', '/push/subscriptions', { token });
ok('re-inscrição não duplica', (listAfter.data ?? []).filter((s) => s.endpoint === ENDPOINT).length === 1, `${listAfter.data?.length} inscrição(ões)`);

// ── 4. Validações ─────────────────────────────────────────────────────────
const badHttp = await api('POST', '/push/subscriptions', { token, body: { endpoint: 'http://evil.example.com/x', keys } });
ok('endpoint http não-local → 400', badHttp.status === 400, `status ${badHttp.status}`);

const badKeys = await api('POST', '/push/subscriptions', { token, body: { endpoint: 'https://push.example.com/bad', keys: { p256dh: 'a==b', auth: 'YXV0aA' } } });
ok('chaves fora de base64url → 400', badKeys.status === 400, `status ${badKeys.status}`);

const badBody = await api('POST', '/push/subscriptions', { token, body: { endpoint: ENDPOINT } });
ok('sem keys → 400', badBody.status === 400, `status ${badBody.status}`);

const noAuth = await api('GET', '/push/vapid-public-key');
ok('sem token → 401', noAuth.status === 401, `status ${noAuth.status}`);

// ── 5. Remoção ────────────────────────────────────────────────────────────
const del = await api('DELETE', `/push/subscriptions?endpoint=${encodeURIComponent(ENDPOINT)}`, { token });
ok('remover dispositivo 200', del.status === 200, `status ${del.status}`);

const listEmpty = await api('GET', '/push/subscriptions', { token });
ok('lista vazia após remoção', !(listEmpty.data ?? []).some((s) => s.endpoint === ENDPOINT), `${listEmpty.data?.length} inscrição(ões)`);

const delAgain = await api('DELETE', `/push/subscriptions?endpoint=${encodeURIComponent(ENDPOINT)}`, { token });
ok('remover de novo → 404', delAgain.status === 404, `status ${delAgain.status}`);

// ── 6. Limpeza: inscrição residual + sessões do admin (limite do FREE) ────
import { createRequire } from 'node:module';
const requireFromApi = createRequire('/home/hk/projetos/nutriguard/apps/api/package.json');
const { PrismaClient } = requireFromApi('@prisma/client');
const prisma = new PrismaClient();
try {
  await prisma.pushSubscription.deleteMany({ where: { endpoint: { startsWith: 'https://push.example.com/smoke/' } } });
  const admin = await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } });
  if (admin) await prisma.session.deleteMany({ where: { userId: admin.id } });
  ok('limpeza (inscrições + sessões do admin)', true);
} catch (e) {
  ok('limpeza (inscrições + sessões do admin)', false, e?.message);
} finally {
  await prisma.$disconnect();
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
