// Smoke test HTTP — Upload seguro (fase 6): allowlist de mime/extensão,
// prefixo {companyId}/ nas chaves, escopo por empresa (403 cross-tenant),
// teto de TTL nas URLs assinadas e fim do endpoint público de view.
//
// Uso (com a API local rodando):
//   node scripts/smoke-upload.mjs
// Requisitos: API em http://localhost:3001 (apps/api) e admin do seed
// (admin@nutriguards.com.br / Admin@123). Cria uma empresa/usuário
// "estrangeiro" via Prisma para os testes de IDOR e limpa tudo ao final,
// inclusive as sessões do admin (plano FREE tem limite de 5 sessões).

import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const API_ENV = resolve(ROOT, 'apps/api/.env');
if (existsSync(API_ENV)) {
  for (const line of readFileSync(API_ENV, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const requireFromApi = createRequire(resolve(ROOT, 'apps/api/package.json'));
const { PrismaClient } = requireFromApi('@prisma/client');
const jwt = requireFromApi('jsonwebtoken');

const BASE = 'http://localhost:3001/api/v1';
const RUN = `smoke-upload-${Date.now()}`;
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

// PNG 1x1 válido (assinatura mágica correta)
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function api(method, path, { token, body, raw } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(raw ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: raw ? body : JSON.stringify(body) } : {}),
  });
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : null;
  return { status: res.status, data, headers: res.headers };
}

const uploadForm = (field, file, folder, token) => {
  const form = new FormData();
  form.append(field, new Blob([file.bytes], { type: file.type }), file.name);
  if (folder) form.append('folder', folder);
  return fetch(`${BASE}/upload/file`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
};

// ── Preparação: login do admin + empresa/usuário "estrangeiro" ──────
const prisma = new PrismaClient();
const cleanup = async () => {
  await prisma.session.deleteMany({ where: { user: { email: { contains: RUN } } } });
  await prisma.user.deleteMany({ where: { email: { contains: RUN } } });
  await prisma.company.deleteMany({ where: { slug: { startsWith: RUN } } });
  const admin = await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } });
  if (admin) await prisma.session.deleteMany({ where: { userId: admin.id } });
};
await cleanup(); // limpeza de rodadas anteriores

const foreignCompany = await prisma.company.create({
  data: { name: 'Empresa Estrangeira Smoke', slug: RUN },
});
const foreignUser = await prisma.user.create({
  data: {
    email: `${RUN}@teste.local`,
    name: 'Usuário Estrangeiro',
    role: 'ADMIN',
    status: 'ACTIVE',
    companyId: foreignCompany.id,
  },
});
const foreignToken = jwt.sign(
  { sub: foreignUser.id, email: foreignUser.email, role: 'ADMIN', companyId: foreignCompany.id, permissions: [] },
  process.env.JWT_SECRET,
  { expiresIn: '1h' },
);
await prisma.session.create({
  data: {
    userId: foreignUser.id,
    token: createHash('sha256').update(foreignToken).digest('hex'),
    expiresAt: new Date(Date.now() + 3600 * 1000),
  },
});

const login = await api('POST', '/auth/login', { body: { email: 'admin@nutriguards.com.br', password: 'Admin@123' } });
ok('login admin', login.status === 200 || login.status === 201, `status ${login.status}`);
const token = login.data?.accessToken ?? login.data?.token ?? login.data?.access_token;
ok('token presente', !!token);
if (!token) {
  console.log('Abortando: sem token');
  await cleanup();
  process.exit(1);
}
const adminCompanyId = login.data?.company?.id ?? (await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } }))?.companyId;
ok('admin tem empresa', !!adminCompanyId, adminCompanyId);

// ── 1. Allowlist de upload ───────────────────────────────────────────
const good = await uploadForm('file', { bytes: PNG_BYTES, type: 'image/png', name: 'ok.png' }, 'smoke', token);
const goodBody = await good.json().catch(() => null);
ok('upload PNG válido → 201', good.status === 201, `status ${good.status}`);
ok('chave prefixada com {companyId}/', (goodBody?.key ?? '').startsWith(`${adminCompanyId}/smoke/`), goodBody?.key);

const html = await uploadForm('file', { bytes: Buffer.from('<html><script>alert(1)</script></html>'), type: 'image/png', name: 'evil.png' }, 'smoke', token);
ok('HTML disfarçado de PNG → 400 (assinatura)', html.status === 400, `status ${html.status}`);

const svg = await uploadForm('file', { bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), type: 'image/svg+xml', name: 'vetor.svg' }, 'smoke', token);
ok('SVG → 400 (mime ativo)', svg.status === 400, `status ${svg.status}`);

const htmlExt = await uploadForm('file', { bytes: PNG_BYTES, type: 'image/png', name: 'pagina.html' }, 'smoke', token);
ok('extensão .html → 400', htmlExt.status === 400, `status ${htmlExt.status}`);

const big = await uploadForm('file', { bytes: Buffer.alloc(11 * 1024 * 1024, 1), type: 'image/png', name: 'grande.png' }, 'smoke', token);
ok('arquivo >10MB → 413 (limite do multer)', big.status === 413, `status ${big.status}`);

const folderTraversal = await uploadForm('file', { bytes: PNG_BYTES, type: 'image/png', name: 'x.png' }, '../etc', token);
ok('pasta com traversal → 400', folderTraversal.status === 400, `status ${folderTraversal.status}`);

// ── 2. Visualização (view-url autenticada) ───────────────────────────
const ownKey = goodBody.key;
const viewOwn = await api('GET', `/upload/view-url?key=${encodeURIComponent(ownKey)}`, { token });
ok('view-url da própria chave → 200', viewOwn.status === 200, `status ${viewOwn.status}`);
const viewUrl = viewOwn.data?.url;
ok('URL assinada emitida', !!viewUrl, viewUrl?.slice(0, 60));

const fetched = viewUrl ? await fetch(viewUrl) : null;
ok('URL assinada baixa o arquivo (200)', fetched?.status === 200, `status ${fetched?.status}`);
const fetchedBytes = fetched ? Buffer.from(await fetched.arrayBuffer()) : Buffer.alloc(0);
ok('bytes conferem com o original', fetchedBytes.equals(PNG_BYTES), `${fetchedBytes.length} bytes`);

const viewNoAuth = await api('GET', `/upload/view-url?key=${encodeURIComponent(ownKey)}`);
ok('view-url sem token → 401', viewNoAuth.status === 401, `status ${viewNoAuth.status}`);

const viewForeign = await api('GET', `/upload/view-url?key=${encodeURIComponent(ownKey)}`, { token: foreignToken });
ok('view-url de chave alheia → 403', viewForeign.status === 403, `status ${viewForeign.status}`);

const viewLegacy = await api('GET', `/upload/view-url?key=${encodeURIComponent('smoke/legado.png')}`, { token });
ok('chave legada sem prefixo → 403', viewLegacy.status === 403, `status ${viewLegacy.status}`);

const oldPublicView = await api('GET', `/upload/view?key=${encodeURIComponent(ownKey)}`, { token });
ok('antigo GET /upload/view não existe mais (404)', oldPublicView.status === 404, `status ${oldPublicView.status}`);

// ── 3. signed-url (download) com teto e escopo ───────────────────────
const signed = await api('POST', '/upload/signed-url', { token, body: { key: ownKey, expiresIn: 120 } });
ok('signed-url da própria chave → 201', signed.status === 201, `status ${signed.status}`);
const expiresParam = signed.data?.url?.match(/X-Amz-Expires=(\d+)/)?.[1];
ok('TTL repassado ao storage', expiresParam && Number(expiresParam) === 120, `X-Amz-Expires=${expiresParam}`);

const signedTooLong = await api('POST', '/upload/signed-url', { token, body: { key: ownKey, expiresIn: 999999 } });
ok('expiresIn acima do teto (3600) → 400 (validação do DTO)', signedTooLong.status === 400, `status ${signedTooLong.status}`);

const signedForeign = await api('POST', '/upload/signed-url', { token: foreignToken, body: { key: ownKey } });
ok('signed-url de chave alheia → 403', signedForeign.status === 403, `status ${signedForeign.status}`);

const signedTraversal = await api('POST', '/upload/signed-url', { token, body: { key: '../etc/passwd' } });
ok('signed-url com traversal → 400', signedTraversal.status === 400, `status ${signedTraversal.status}`);

// ── 4. upload-url (PUT assinado) com prefixo e allowlist ─────────────
const putUrl = await api('POST', '/upload/upload-url', { token, body: { key: 'smoke/direto.pdf', contentType: 'application/pdf', size: 1024 } });
ok('upload-url → 201', putUrl.status === 201, `status ${putUrl.status}`);
ok('chave retornada já prefixada', (putUrl.data?.key ?? '').startsWith(`${adminCompanyId}/smoke/`), putUrl.data?.key);
const putExpires = putUrl.data?.url?.match(/X-Amz-Expires=(\d+)/)?.[1];
ok('upload-url TTL ≤ 600s', putExpires && Number(putExpires) <= 600, `X-Amz-Expires=${putExpires}`);

const putHtml = await api('POST', '/upload/upload-url', { token, body: { key: 'smoke/x.html', contentType: 'text/html' } });
ok('upload-url com contentType ativo → 400', putHtml.status === 400, `status ${putHtml.status}`);

const putTraversal = await api('POST', '/upload/upload-url', { token, body: { key: '../../x.pdf', contentType: 'application/pdf' } });
ok('upload-url com traversal → 400', putTraversal.status === 400, `status ${putTraversal.status}`);

// ── 5. DELETE com escopo ─────────────────────────────────────────────
const delForeign = await api('DELETE', `/upload/file/${encodeURIComponent(ownKey)}`, { token: foreignToken });
ok('delete de chave alheia → 403', delForeign.status === 403, `status ${delForeign.status}`);

const delOwn = await api('DELETE', `/upload/file/${encodeURIComponent(ownKey)}`, { token });
ok('delete da própria chave → 200', delOwn.status === 200, `status ${delOwn.status}`);

const viewAfterDelete = await api('GET', `/upload/view-url?key=${encodeURIComponent(ownKey)}`, { token });
ok('view-url após delete → 200 (URL é emitida; objeto some do storage)', viewAfterDelete.status === 200, `status ${viewAfterDelete.status}`);

// ── 6. Limpeza ───────────────────────────────────────────────────────
const { S3Client, DeleteObjectCommand, ListObjectsV2Command } = requireFromApi('@aws-sdk/client-s3');
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY },
  forcePathStyle: true,
});
try {
  const listed = await s3.send(
    new ListObjectsV2Command({ Bucket: process.env.S3_BUCKET, Prefix: `${adminCompanyId}/smoke/` }),
  );
  for (const obj of listed.Contents ?? []) {
    await s3.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: obj.Key }));
  }
  await cleanup();
  ok('limpeza (objetos smoke + empresa/usuário/sessões)', true);
} catch (e) {
  ok('limpeza (objetos smoke + empresa/usuário/sessões)', false, e?.message);
} finally {
  await prisma.$disconnect();
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM' : `\n${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
