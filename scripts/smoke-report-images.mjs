// Smoke test HTTP — Imagens em Relatórios (upload, inserção no conteúdo,
// visualização, substituição, exclusão segura, dedup por hash, PDF com
// imagens e isolamento entre empresas).
//
// Uso (com a API local rodando):
//   node scripts/smoke-report-images.mjs
// Requisitos: API em http://localhost:3001 e admin do seed
// (admin@nutriguards.com.br / Admin@123). Cria uma empresa/usuário
// "estrangeiro" via Prisma para os testes de isolamento e limpa tudo
// ao final, inclusive as sessões do admin (plano FREE tem limite).

import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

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
const { S3Client, HeadObjectCommand } = requireFromApi('@aws-sdk/client-s3');

const BASE = 'http://localhost:3001/api/v1';
const RUN = `smoke-rptimg-${Date.now()}`;
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};

// ── PNG real gerado em runtime (IHDR + IDAT via zlib + IEND) ────────
function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = [];
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (const byte of buf) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makePng(width, height, [r, g, b] = [200, 30, 30]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = r;
    row[2 + x * 3] = g;
    row[3 + x * 3] = b;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const PNG_RED_40x30 = makePng(40, 30, [200, 30, 30]);
const PNG_BLUE_60x20 = makePng(60, 20, [30, 60, 200]);
const PNG_GREEN_60x40 = makePng(60, 40, [40, 180, 80]);
const PNG_GRAY_50x50 = makePng(50, 50, [120, 120, 120]);

// WEBP sintético (só assinatura — valida aceite do formato; não vai ao PDF)
const WEBP_BYTES = (() => {
  const b = Buffer.alloc(20);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(12, 4);
  b.write('WEBP', 8, 'ascii');
  b.write('VP8 ', 12, 'ascii');
  return b;
})();
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const GIF_BYTES = Buffer.from('GIF89a.........', 'ascii');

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

const uploadImages = (reportId, files, token) => {
  const form = new FormData();
  for (const f of files) form.append('files', new Blob([f.bytes], { type: f.type }), f.name);
  return fetch(`${BASE}/reports/${reportId}/images`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
};

const replaceImage = (imageId, file, token) => {
  const form = new FormData();
  form.append('file', new Blob([file.bytes], { type: file.type }), file.name);
  return fetch(`${BASE}/reports/images/${imageId}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
};

// ── MinIO (verificação de objetos no bucket) ────────────────────────
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
  region: process.env.S3_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
    secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin',
  },
  forcePathStyle: true,
});
const BUCKET = process.env.S3_BUCKET || 'nutriguard';
async function headObject(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

// ── Preparação ──────────────────────────────────────────────────────
const prisma = new PrismaClient();
const cleanup = async () => {
  await prisma.session.deleteMany({ where: { user: { email: { contains: RUN } } } });
  await prisma.user.deleteMany({ where: { email: { contains: RUN } } });
  await prisma.company.deleteMany({ where: { slug: { startsWith: RUN } } });
  const admin = await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } });
  if (admin) await prisma.session.deleteMany({ where: { userId: admin.id } });
};
await cleanup();

// empresa/usuário "estrangeiro" para IDOR
const foreignCompany = await prisma.company.create({
  data: { name: 'Empresa Estrangeira RptImg', slug: RUN },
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
const adminCompanyId = login.data?.company?.id ??
  (await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } }))?.companyId;

// relatório principal
const created = await api('POST', '/reports', {
  token,
  body: { title: `Relatório com imagens ${RUN}`, type: 'INSPECTION' },
});
ok('cria relatório → 201', created.status === 201, `status ${created.status}`);
const reportId = created.data?.id;
ok('reportId presente', !!reportId);

// relatório "antigo" (sem imagens) — teste de regressão
const legacy = await api('POST', '/reports', {
  token,
  body: { title: `Relatório antigo ${RUN}`, type: 'CUSTOM' },
});
const legacyId = legacy.data?.id;

// relatório extra — imagens de outro relatório + exclusão segura cross-report
const other = await api('POST', '/reports', {
  token,
  body: { title: `Relatório extra ${RUN}`, type: 'CUSTOM' },
});
const otherId = other.data?.id;

// ── 1. Uploads válidos ──────────────────────────────────────────────
const up1 = await uploadImages(reportId, [
  { bytes: PNG_RED_40x30, type: 'image/png', name: 'cozinha.png' },
  { bytes: PNG_BLUE_60x20, type: 'image/png', name: 'fachada.png' },
], token);
const up1Body = await up1.json().catch(() => null);
ok('upload 2 PNGs → 201', up1.status === 201, `status ${up1.status}`);
ok('retorna 2 imagens', Array.isArray(up1Body) && up1Body.length === 2);
const imgA = up1Body?.[0];
const imgB = up1Body?.[1];
ok('imagem A tem URL assinada', !!imgA?.url && imgA.url.includes('X-Amz'), imgA?.url?.slice(0, 80));
ok('dimensões A gravadas (40x30)', imgA?.width === 40 && imgA?.height === 30, `${imgA?.width}x${imgA?.height}`);
ok('imagem A pertence ao relatório/empresa', imgA?.reportId === reportId && imgA?.companyId === adminCompanyId);

// ── 2. Validação de formato (frontend+backend; aqui backend) ────────
const html = await uploadImages(reportId, [{ bytes: Buffer.from('<html><script>alert(1)</script></html>'), type: 'image/png', name: 'evil.png' }], token);
ok('HTML disfarçado de PNG → 400', html.status === 400, `status ${html.status}`);
const gif = await uploadImages(reportId, [{ bytes: GIF_BYTES, type: 'image/gif', name: 'anim.gif' }], token);
ok('GIF → 400 (formato de relatório restrito)', gif.status === 400, `status ${gif.status}`);
const noExt = await uploadImages(reportId, [{ bytes: PNG_RED_40x30, type: 'image/png', name: 'semextensao' }], token);
ok('PNG sem extensão → 400', noExt.status === 400, `status ${noExt.status}`);
const webp = await uploadImages(reportId, [{ bytes: WEBP_BYTES, type: 'image/webp', name: 'foto.webp' }], token);
ok('WEBP → 201', webp.status === 201, `status ${webp.status}`);
const jpeg = await uploadImages(reportId, [{ bytes: JPEG_BYTES, type: 'image/jpeg', name: 'foto.jpg' }], token);
ok('JPEG → 201', jpeg.status === 201, `status ${jpeg.status}`);
const webpId = (await webp.json())?.[0]?.id;
const jpegId = (await jpeg.json())?.[0]?.id;

// ── 3. Tamanho máximo (limite configurável 10MB) ────────────────────
const oversized = Buffer.concat([PNG_RED_40x30, Buffer.alloc(11 * 1024 * 1024)]);
const big = await uploadImages(reportId, [{ bytes: oversized, type: 'image/png', name: 'gigante.png' }], token);
const bigBody = await big.json().catch(() => null);
ok('arquivo > 10MB → 400 com mensagem clara', big.status === 400 && /limite|excede/i.test(bigBody?.message ?? ''), `status ${big.status} — ${bigBody?.message}`);

// ── 4. Dedup por conteúdo ───────────────────────────────────────────
const dup = await uploadImages(reportId, [{ bytes: PNG_RED_40x30, type: 'image/png', name: 'copia.png' }], token);
const dupBody = await dup.json().catch(() => null);
ok('reupload do mesmo conteúdo → 201', dup.status === 201, `status ${dup.status}`);
const dupId = dupBody?.[0]?.id;
const keys = await prisma.reportImage.findMany({ where: { id: { in: [imgA.id, dupId] } }, select: { key: true } });
ok('dedup: mesma chave de objeto', keys.length === 2 && keys[0].key === keys[1].key, keys.map((k) => k.key).join(' | '));

// ── 5. Inserção no conteúdo (posição = ordem dos blocos) ────────────
const contentPatch = await api('PATCH', `/reports/${reportId}`, {
  token,
  body: {
    content: [
      { type: 'image', imageId: imgA.id, caption: 'Área de manipulação', widthPct: 100 },
      { type: 'image', imageId: imgB.id, widthPct: 50 },
      { type: 'image', imageId: dupId, caption: 'Cópia', widthPct: 25 },
    ],
  },
});
ok('PATCH conteúdo com 3 blocos → 200', contentPatch.status === 200, `status ${contentPatch.status}`);
const fetched = await api('GET', `/reports/${reportId}`, { token });
ok('GET relatório traz conteúdo e imagens', fetched.status === 200 && Array.isArray(fetched.data?.content) && fetched.data.content.length === 3 && Array.isArray(fetched.data?.images), `blocos: ${fetched.data?.content?.length}`);
ok('salvar conteúdo remove uploads órfãos (não inseridos)', !(await prisma.reportImage.findFirst({ where: { id: webpId } })) && !(await prisma.reportImage.findFirst({ where: { id: jpegId } })));

// ── 6. Listagem com URLs assinadas + leitura real da imagem ─────────
const listed = await api('GET', `/reports/${reportId}/images`, { token });
ok('GET /images lista só as referenciadas (3)', listed.status === 200 && Array.isArray(listed.data) && listed.data.length === 3, `status ${listed.status} — itens: ${listed.data?.length}`);
const imgFetch = listed.data?.find((i) => i.id === imgA.id);
const imgResp = imgFetch ? await fetch(imgFetch.url) : null;
const imgBytes = imgResp ? Buffer.from(await imgResp.arrayBuffer()) : Buffer.alloc(0);
ok('URL assinada baixa a imagem real (PNG)', imgResp?.status === 200 && imgBytes.length > 50 && imgBytes[0] === 0x89, `status ${imgResp?.status} — ${imgBytes.length} bytes`);

// ── 7. Validação de propriedade no conteúdo ─────────────────────────
const foreignImgResp = await uploadImages(otherId, [{ bytes: PNG_GRAY_50x50, type: 'image/png', name: 'do-outro.png' }], token);
const foreignImgId = (await foreignImgResp.json())?.[0]?.id;
const foreignKey = (await prisma.reportImage.findUnique({ where: { id: foreignImgId } }))?.key;
const badContent = await api('PATCH', `/reports/${reportId}`, {
  token,
  body: { content: [{ type: 'image', imageId: foreignImgId }] },
});
ok('bloco referenciando imagem de OUTRO relatório → 400', badContent.status === 400, `status ${badContent.status}`);
const badBlock = await api('PATCH', `/reports/${reportId}`, {
  token,
  body: { content: [{ type: 'video', url: 'x' }] },
});
ok('tipo de bloco inválido → 400', badBlock.status === 400, `status ${badBlock.status}`);

// ── 8. Remover bloco: linha sai, objeto compartilhado fica ──────────
const keyOfDup = (await prisma.reportImage.findUnique({ where: { id: dupId } }))?.key;
const removedBlock = await api('PATCH', `/reports/${reportId}`, {
  token,
  body: {
    content: [
      { type: 'image', imageId: imgA.id, caption: 'Área de manipulação', widthPct: 100 },
      { type: 'image', imageId: imgB.id, widthPct: 50 },
    ],
  },
});
ok('remover bloco (cópia) → 200', removedBlock.status === 200, `status ${removedBlock.status}`);
ok('linha da imagem removida sai do banco', !(await prisma.reportImage.findUnique({ where: { id: dupId } })));
ok('objeto continua no bucket (chave compartilhada por dedup)', await headObject(keyOfDup), keyOfDup);

// ── 8b. Dedup entre relatórios da mesma empresa ─────────────────────
// (a API não expõe a chave interna — a verificação é direto no banco)
const imgCResp = await uploadImages(reportId, [{ bytes: PNG_GRAY_50x50, type: 'image/png', name: 'igual-ao-outro.png' }], token);
const imgC = (await imgCResp.json())?.[0];
const imgCRow = imgC?.id ? await prisma.reportImage.findUnique({ where: { id: imgC.id } }) : null;
ok('dedup cross-report: mesma chave do relatório extra', !!imgCRow && imgCRow.key === foreignKey, `${imgCRow?.key} | ${foreignKey}`);

// ── 8c. Conteúdo vazio remove as linhas; objetos só caem sem referência
const keyA = (await prisma.reportImage.findUnique({ where: { id: imgA.id } }))?.key;
const keyB = (await prisma.reportImage.findUnique({ where: { id: imgB.id } }))?.key;
const emptyContent = await api('PATCH', `/reports/${reportId}`, { token, body: { content: [] } });
ok('conteúdo vazio → 200', emptyContent.status === 200, `status ${emptyContent.status}`);
ok('todas as linhas do relatório removidas', (await prisma.reportImage.count({ where: { reportId } })) === 0);
ok('objeto A sai do bucket após remoção', keyA ? !(await headObject(keyA)) : true);
ok('objeto B sai do bucket após remoção', keyB ? !(await headObject(keyB)) : true);
ok('objeto do dedup sai após última referência', !(await headObject(keyOfDup)));
ok('exclusão segura: objeto do outro relatório continua no bucket', await headObject(foreignKey), foreignKey);

// ── 9. PDF com imagens embutidas ────────────────────────────────────
const reUp = await uploadImages(reportId, [
  { bytes: PNG_RED_40x30, type: 'image/png', name: 'cozinha.png' },
  { bytes: PNG_BLUE_60x20, type: 'image/png', name: 'fachada.png' },
], token);
const reUpBody = await reUp.json();
const pdfBlocks = reUpBody.map((img, i) => ({
  type: 'image',
  imageId: img.id,
  ...(i === 0 ? { caption: 'Registro 1' } : {}),
  widthPct: i === 0 ? 100 : 50,
}));
const pdfContentPatch = await api('PATCH', `/reports/${reportId}`, { token, body: { content: pdfBlocks } });
ok('insere imagens no conteúdo para o PDF → 200', pdfContentPatch.status === 200, `status ${pdfContentPatch.status}`);
const withImgs = await api('POST', `/reports/${reportId}/generate-pdf`, { token });
ok('gera PDF com imagens → 201', [200, 201].includes(withImgs.status), `status ${withImgs.status}`);
const pdfResp = await fetch(withImgs.data?.pdfUrl);
const pdfBytes = Buffer.from(await pdfResp.arrayBuffer());
ok('PDF baixável e válido', pdfResp.status === 200 && pdfBytes.length > 2000 && pdfBytes.slice(0, 4).toString() === '%PDF', `${pdfBytes.length} bytes`);

// PDF de relatório antigo (regressão)
const legacyPdf = await api('POST', `/reports/${legacyId}/generate-pdf`, { token });
const legacyResp = await fetch(legacyPdf.data?.pdfUrl);
const legacyBytes = Buffer.from(await legacyResp.arrayBuffer());
ok('relatório antigo (sem imagens) ainda gera PDF', legacyResp.status === 200 && legacyBytes.slice(0, 4).toString() === '%PDF', `${legacyBytes.length} bytes`);
ok('PDF com imagens embute as imagens (bem maior)', pdfBytes.length > legacyBytes.length + 2000, `${pdfBytes.length} vs ${legacyBytes.length}`);

// ── 10. Substituição ────────────────────────────────────────────────
const cur = await prisma.reportImage.findFirst({ where: { reportId }, orderBy: { createdAt: 'asc' } });
const oldKey = cur?.key;
const repl = await replaceImage(cur.id, { bytes: PNG_GREEN_60x40, type: 'image/png', name: 'nova.png' }, token);
const replBody = await repl.json().catch(() => null);
ok('substituição → 200 com nova URL', repl.status === 200 && !!replBody?.url, `status ${repl.status}`);
const newRow = await prisma.reportImage.findUnique({ where: { id: cur.id } });
ok('linha atualizada (novo nome/dimensões)', newRow?.name === 'nova.png' && newRow?.width === 60 && newRow?.height === 40, `${newRow?.name} ${newRow?.width}x${newRow?.height}`);
ok('objeto antigo removido do bucket', oldKey ? !(await headObject(oldKey)) : true);

// ── 11. DELETE do endpoint de imagem ────────────────────────────────
const second = await prisma.reportImage.findFirst({ where: { reportId, id: { not: cur.id } }, orderBy: { createdAt: 'asc' } });
const delKey = second?.key;
const del = await api('DELETE', `/reports/images/${second.id}`, { token });
ok('DELETE /reports/images/:id → 200', del.status === 200, `status ${del.status}`);
ok('linha removida', !(await prisma.reportImage.findUnique({ where: { id: second.id } })));
ok('objeto removido do bucket', delKey ? !(await headObject(delKey)) : true);

// ── 12. Isolamento entre empresas ───────────────────────────────────
const foreignList = await api('GET', `/reports/${reportId}/images`, { token: foreignToken });
ok('estrangeiro lista imagens → 404', foreignList.status === 404, `status ${foreignList.status}`);
const foreignGet = await api('GET', `/reports/${reportId}`, { token: foreignToken });
ok('estrangeiro vê relatório → 404', foreignGet.status === 404, `status ${foreignGet.status}`);
const foreignUp = await uploadImages(reportId, [{ bytes: PNG_RED_40x30, type: 'image/png', name: 'x.png' }], foreignToken);
ok('estrangeiro envia imagem → 404', foreignUp.status === 404, `status ${foreignUp.status}`);
const foreignDel = await api('DELETE', `/reports/images/${cur.id}`, { token: foreignToken });
ok('estrangeiro remove imagem → 404', foreignDel.status === 404, `status ${foreignDel.status}`);
const foreignPdf = await api('GET', `/reports/${reportId}/pdf`, { token: foreignToken });
ok('estrangeiro pega PDF → 404', foreignPdf.status === 404, `status ${foreignPdf.status}`);

// ── 13. Exclusão do relatório limpa linhas e objetos ────────────────
const beforeDel = await prisma.reportImage.findMany({ where: { reportId }, select: { key: true } });
const delReport = await api('DELETE', `/reports/${reportId}`, { token });
ok('DELETE relatório → 200', delReport.status === 200, `status ${delReport.status}`);
ok('linhas de imagem removidas (cascade)', (await prisma.reportImage.count({ where: { reportId } })) === 0);
let allObjectsGone = true;
for (const { key } of beforeDel) {
  if (await headObject(key)) allObjectsGone = false;
}
ok('objetos do relatório removidos do bucket', allObjectsGone);

// ── Limpeza ─────────────────────────────────────────────────────────
await api('DELETE', `/reports/${legacyId}`, { token });
await api('DELETE', `/reports/${otherId}`, { token });
ok('objeto do relatório extra sai após a última referência', !(await headObject(foreignKey)), foreignKey);
await prisma.reportImage.deleteMany({ where: { companyId: adminCompanyId, report: { title: { contains: RUN } } } });
await cleanup();

console.log(failures === 0 ? '\n✅ Todos os testes passaram' : `\n❌ ${failures} teste(s) falharam`);
process.exit(failures === 0 ? 0 : 1);
