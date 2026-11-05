// Verificação periódica das fontes oficiais da biblioteca LEIS.
//
// Percorre todas as leis do banco e testa cada officialUrl/officialPdfUrl com
// HEAD (fallback GET). Reporta links quebrados para atualização manual — nunca
// corrige dados automaticamente (as normas oficiais só mudam por edição humana).
//
// Uso: node scripts/check-laws.mjs [--save] [--verbose]
//   --save     grava lastVerifiedAt = agora em todas as leis com link OK
//   --verbose  imprime cada link e seu status
//
// Saída: tabela resumida + código de saída 1 quando houver link quebrado.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const requireFromApi = createRequire('/home/hk/projetos/nutriguard/apps/api/package.json');
const envText = readFileSync('/home/hk/projetos/nutriguard/apps/api/.env', 'utf8');
for (const line of envText.split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}

const { PrismaClient } = requireFromApi('@prisma/client');
const prisma = new PrismaClient();

const SAVE = process.argv.includes('--save');
const VERBOSE = process.argv.includes('--verbose');
const CONCURRENCY = 4;
const TIMEOUT_MS = 25_000;

async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const headers = {
    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    accept: '*/*',
  };
  try {
    let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal, headers });
    // Alguns portais oficiais não respondem HEAD — tenta GET curto
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller.signal, headers });
    }
    return { url, ok: res.ok || res.status === 403, status: res.status };
    // 403: protegido por WAF/CDN mas o documento existe (portais .gov comuns)
  } catch (e) {
    // WAFs (ex.: planalto.gov.br) bloqueiam o TLS fingerprint do fetch do Node;
    // fallback via curl com user-agent de navegador antes de declarar quebrado.
    try {
      const { stdout } = await execFileAsync('curl', [
        '-s', '-o', '/dev/null', '-w', '%{http_code}',
        '-L', '--max-time', String(Math.round(TIMEOUT_MS / 1000)),
        '-A', headers['user-agent'],
        url,
      ], { timeout: TIMEOUT_MS + 5000 });
      const code = Number(stdout.trim());
      return { url, ok: code >= 200 && code < 400, status: code || `ERR: ${e?.message?.slice(0, 40)}` };
    } catch (curlErr) {
      return { url, ok: false, status: e?.name === 'AbortError' ? 'TIMEOUT' : `ERR: ${e?.message?.slice(0, 60)}` };
    }
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const laws = await prisma.law.findMany({ select: { id: true, number: true, officialUrl: true, officialPdfUrl: true, lastVerifiedAt: true } });
  const links = laws.flatMap((l) => [
    ...(l.officialUrl ? [{ law: l, url: l.officialUrl, kind: 'url' }] : []),
    ...(l.officialPdfUrl ? [{ law: l, url: l.officialPdfUrl, kind: 'pdf' }] : []),
  ]);

  const queue = [...links];
  const results = [];
  async function worker() {
    while (queue.length) {
      const item = queue.shift();
      const r = await checkUrl(item.url);
      results.push({ ...item, ...r });
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length || 1) }, worker));

  const broken = results.filter((r) => !r.ok);
  const okLaws = new Set(results.filter((r) => r.ok).map((r) => r.law.id));

  console.log(`\nFontes verificadas: ${results.length} links de ${laws.length} normas\n`);
  if (VERBOSE) {
    for (const r of results) {
      console.log(`${r.ok ? 'OK ' : 'FALHA'} [${r.status}] ${r.law.number} (${r.kind}) ${r.url}`);
    }
    console.log('');
  }

  if (broken.length) {
    console.log('⚠️  LINKS QUEBRADOS — exigem atualização manual (edite via PATCH admin):');
    for (const b of broken) {
      console.log(`  ✗ ${b.law.number} (${b.kind}) → ${b.status}\n    ${b.url}`);
    }
  } else {
    console.log('✅ Todos os links oficiais respondem.');
  }

  if (SAVE) {
    // Só grava lastVerifiedAt nas normas cujos links responderam
    const now = new Date().toISOString();
    const ids = [...okLaws];
    const { count } = await prisma.law.updateMany({ where: { id: { in: ids } }, data: { lastVerifiedAt: now } });
    console.log(`\nlastVerifiedAt atualizado em ${count} norma(s) (${now}).`);
  } else {
    console.log('\n(dica: rode com --save para gravar a data de verificação nas normas OK)');
  }

  await prisma.$disconnect();
  process.exit(broken.length ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(2);
});
