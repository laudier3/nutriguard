// ===================================================================
// Migração de chaves legadas de upload (auditoria A4)
//
// Antes da correção de escopo, as chaves de objeto eram geradas como
// `{pasta}/{uuid}.{ext}` — sem vínculo com a empresa. Agora toda chave
// nasce com o prefixo `{companyId}/` e o acesso é validado por prefixo.
//
// Este script reescreve as referências legadas do banco para o novo
// layout, copiando o objeto no MinIO (copy + delete) e atualizando a
// linha correspondente. É idempotente e seguro: chaves já prefixadas
// são ignoradas e objetos ausentes do storage são apenas reportados.
//
// Uso (com a API parada ou rodando — é só storage + banco):
//   node scripts/migrate-legacy-upload-keys.mjs           # dry-run (plano)
//   node scripts/migrate-legacy-upload-keys.mjs --apply   # executa de fato
//
// Configuração lida de apps/api/.env (S3_*, DATABASE_URL).
// ===================================================================

import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const API_ENV = resolve(ROOT, 'apps/api/.env');
const APPLY = process.argv.includes('--apply');

// ── .env mínimo (não sobrescreve variáveis já definidas) ─────────────
if (existsSync(API_ENV)) {
  for (const line of readFileSync(API_ENV, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const requireFromApi = createRequire(resolve(ROOT, 'apps/api/package.json'));
const { PrismaClient } = requireFromApi('@prisma/client');
const {
  S3Client,
  HeadObjectCommand,
  CopyObjectCommand,
  DeleteObjectCommand,
} = requireFromApi('@aws-sdk/client-s3');

const prisma = new PrismaClient();
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
  forcePathStyle: true,
});
const BUCKET = process.env.S3_BUCKET;

const results = { migrated: 0, skipped: 0, missing: 0, noOwner: 0, errors: 0 };
const log = (msg) => console.log(`${APPLY ? '[apply]' : '[dry] '} ${msg}`);

/** Extrai a chave de uma URL legada do formato http(s)://host/bucket/key */
function keyFromValue(value) {
  if (!value) return null;
  if (!/^https?:\/\//.test(value)) return value;
  try {
    const segments = new URL(value).pathname.split('/').filter(Boolean);
    if (segments.length === 0) return null;
    // primeiro segmento é o bucket; o resto é a chave
    return segments.slice(1).join('/') || null;
  } catch {
    return null;
  }
}

function isSafeKey(key) {
  return (
    !!key &&
    !key.includes('..') &&
    !key.includes('\\') &&
    !key.startsWith('/') &&
    key.length <= 1024
  );
}

/** Cabeçalho do objeto (para saber se existe antes de copiar). */
async function objectExists(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch (e) {
    if (e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404) return false;
    // outros erros (rede, credencial) não devem ser tratados como ausência
    throw e;
  }
}

/**
 * Processa um conjunto de linhas: {table, field, rows, ownerOf, update}.
 * ownerOf(row) → companyId | null; update(row, newKey) → Promise<void>.
 */
async function migrateTable({ table, field, rows, ownerOf, update }) {
  for (const row of rows) {
    const value = row[field];
    if (!value) continue;

    const companyId = ownerOf(row);
    if (!companyId) {
      results.noOwner++;
      log(`SEM EMPRESA — ${table} ${row.id} (${field}) mantido como está`);
      continue;
    }

    const oldKey = keyFromValue(value);
    if (!isSafeKey(oldKey)) {
      results.errors++;
      log(`CHAVE INVÁLIDA — ${table} ${row.id}: "${value}" (não migrado)`);
      continue;
    }

    const newKey = `${companyId}/${oldKey}`;
    if (oldKey.startsWith(`${companyId}/`)) {
      results.skipped++;
      continue; // já migrado
    }

    let exists = true;
    try {
      exists = await objectExists(oldKey);
    } catch (e) {
      results.errors++;
      log(`ERRO ao verificar "${oldKey}" (${table} ${row.id}): ${e?.message}`);
      continue;
    }
    if (!exists) {
      results.missing++;
      log(`OBJETO AUSENTE — ${table} ${row.id}: "${oldKey}" não existe no storage (não migrado)`);
      continue;
    }

    log(`${table} ${row.id}: "${oldKey}" → "${newKey}"`);
    if (!APPLY) {
      results.migrated++;
      continue;
    }

    try {
      await s3.send(
        new CopyObjectCommand({
          Bucket: BUCKET,
          Key: newKey,
          CopySource: `${BUCKET}/${encodeURIComponent(oldKey)}`,
        }),
      );
      await update(row, newKey);
      await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: oldKey }));
      results.migrated++;
    } catch (e) {
      results.errors++;
      log(`ERRO ao migrar "${oldKey}" (${table} ${row.id}): ${e?.message}`);
    }
  }
}

// ── Levantamento das referências ──────────────────────────────────────
const [users, companies, clientFiles, docVersions, attachments, certificates] = await Promise.all([
  prisma.user.findMany({ where: { avatar: { not: null } }, select: { id: true, companyId: true, avatar: true } }),
  prisma.company.findMany({
    where: { OR: [{ logo: { not: null } }, { favicon: { not: null } }] },
    select: { id: true, logo: true, favicon: true },
  }),
  prisma.clientFile.findMany({
    select: { id: true, url: true, client: { select: { companyId: true } } },
  }),
  prisma.documentVersion.findMany({
    select: { id: true, fileUrl: true, document: { select: { companyId: true } } },
  }),
  prisma.inspectionAttachment.findMany({
    select: { id: true, url: true, inspection: { select: { companyId: true } } },
  }),
  prisma.supplierCertificate.findMany({
    select: { id: true, fileUrl: true, supplier: { select: { companyId: true } } },
  }),
]);

console.log(`Modo: ${APPLY ? 'APLICAÇÃO' : 'DRY-RUN'} · bucket "${BUCKET}"`);
console.log(`Referências encontradas: users=${users.length} companies=${companies.length} ` +
  `clientFiles=${clientFiles.length} docVersions=${docVersions.length} attachments=${attachments.length} certificates=${certificates.length}\n`);

await migrateTable({
  table: 'User',
  field: 'avatar',
  rows: users,
  ownerOf: (r) => r.companyId,
  update: (r, key) => prisma.user.update({ where: { id: r.id }, data: { avatar: key } }),
});

await migrateTable({
  table: 'Company',
  field: 'logo',
  rows: companies.filter((c) => c.logo),
  ownerOf: (r) => r.id,
  update: (r, key) => prisma.company.update({ where: { id: r.id }, data: { logo: key } }),
});

await migrateTable({
  table: 'Company',
  field: 'favicon',
  rows: companies.filter((c) => c.favicon),
  ownerOf: (r) => r.id,
  update: (r, key) => prisma.company.update({ where: { id: r.id }, data: { favicon: key } }),
});

await migrateTable({
  table: 'ClientFile',
  field: 'url',
  rows: clientFiles,
  ownerOf: (r) => r.client?.companyId ?? null,
  update: (r, key) => prisma.clientFile.update({ where: { id: r.id }, data: { url: key } }),
});

await migrateTable({
  table: 'DocumentVersion',
  field: 'fileUrl',
  rows: docVersions,
  ownerOf: (r) => r.document?.companyId ?? null,
  update: (r, key) => prisma.documentVersion.update({ where: { id: r.id }, data: { fileUrl: key } }),
});

await migrateTable({
  table: 'InspectionAttachment',
  field: 'url',
  rows: attachments,
  ownerOf: (r) => r.inspection?.companyId ?? null,
  update: (r, key) => prisma.inspectionAttachment.update({ where: { id: r.id }, data: { url: key } }),
});

await migrateTable({
  table: 'SupplierCertificate',
  field: 'fileUrl',
  rows: certificates,
  ownerOf: (r) => r.supplier?.companyId ?? null,
  update: (r, key) => prisma.supplierCertificate.update({ where: { id: r.id }, data: { fileUrl: key } }),
});

console.log(
  `\nResumo: ${results.migrated} migrado(s)${APPLY ? '' : ' (plano)'} · ${results.skipped} já migrado(s) · ` +
    `${results.missing} objeto(s) ausente(s) · ${results.noOwner} sem empresa · ${results.errors} erro(s)`,
);
if (!APPLY && results.migrated > 0) {
  console.log('Execute com --apply para aplicar as mudanças (cópia + atualização + remoção do objeto antigo).');
}

await prisma.$disconnect();
