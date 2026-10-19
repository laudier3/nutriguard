// Smoke test HTTP — tabela de testes obrigatória do PROMPT MESTRE
// (modos em branco/preenchido/simulação, dedup, verificação pré-exportação,
// exportações XLSX/PDF/CSV reabertas e logotipo gerado).
//
// Uso (com a API local rodando e o seed aplicado):
//   node scripts/smoke-sheets.mjs
// Requisitos: API em http://localhost:3001 (apps/api) e admin do seed
// (admin@nutriguards.com.br / Admin@123). Limpa os documentos criados ao final.

const BASE = 'http://localhost:3001/api/v1';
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
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
}

// ── 1. Login ──────────────────────────────────────────────────────────
const login = await api('POST', '/auth/login', { body: { email: 'admin@nutriguards.com.br', password: 'Admin@123' } });
ok('login admin', login.status === 201 || login.status === 200, `status ${login.status}`);
const token = login.data?.accessToken ?? login.data?.token ?? login.data?.access_token;
ok('token presente', !!token);
if (!token) { console.log('Abortando: sem token'); process.exit(1); }

// Limpa resíduos de execuções anteriores ABORTADAS (o cleanup do final não
// roda se o script morre no meio — a geração com as mesmas datas daria 409
// em cascata). Escopo: planilhas do smoke (unitName "Cozinha Central") na
// empresa do admin — nunca toca dados reais de usuários.
{
  const { createRequire } = await import('node:module');
  const reqApi = createRequire('/home/hk/projetos/nutriguard/apps/api/package.json');
  const { PrismaClient } = reqApi('@prisma/client');
  const prisma = new PrismaClient();
  const adminUser = await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } });
  const removed = await prisma.sheet.deleteMany({
    where: {
      unitName: 'Cozinha Central',
      ...(adminUser?.companyId ? { companyId: adminUser.companyId } : {}),
    },
  });
  if (removed.count) console.log(`  cleanup prévio: ${removed.count} planilha(s) de execuções abortadas removidas`);
  await prisma.$disconnect();
}

// ── 2. Catálogo de modelos ────────────────────────────────────────────
const catalog = await api('GET', '/sheets/templates', { token });
ok('catálogo 200', catalog.status === 200, `status ${catalog.status}`);
ok('28 modelos', catalog.data?.templates?.length === 28, `${catalog.data?.templates?.length} modelos`);
const buffet = catalog.data?.templates?.find((t) => t.id === 'controle-buffet-frio');
const semanal = catalog.data?.templates?.find((t) => t.id === 'controle-diario-temperaturas-semana');
ok('MODELO A — Buffet Frio no catálogo', !!buffet);
ok('MODELO B — Equipamentos (semanal) no catálogo', !!semanal);

// ── 3. MODELO A em branco ─────────────────────────────────────────────
const blankA = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-buffet-frio', mode: 'blank',
  referenceDate: '2026-10-17', referenceEndAt: '2026-10-18', period: 'custom', unitName: 'Cozinha Central',
} });
ok('gerar A em branco', blankA.status === 201, `status ${blankA.status}`);
const blankAContent = blankA.data?.content ?? {};
const alimRows = blankAContent.tables?.alimentos_tab?.rows ?? [];
ok('A em branco: 49 linhas de alimentos', alimRows.length === 49, `${alimRows.length} linhas`);
ok('A em branco: primeira linha Abóbora', alimRows[0]?.alimento === 'Abóbora', String(alimRows[0]?.alimento));
ok('A em branco: última linha Torta holandesa', alimRows[48]?.alimento === 'Torta holandesa', String(alimRows[48]?.alimento));
ok('A em branco: medições vazias', alimRows.every((r) => r.temp1_11 == null && r.temp1_18 == null), 'todas null');
ok('A em branco: data do 1º controle preenchida', alimRows.every((r) => r.data === '2026-10-17'));
ok('A em branco: data do 2º controle (dateEnd) preenchida', alimRows.every((r) => r.data2 === '2026-10-18'));
ok('A em branco: responsável vazio', blankAContent.fields?.responsavel_preenchimento == null || blankAContent.fields?.responsavel_preenchimento === '');
ok('A em branco: demo false', blankA.data?.demo === false);

// ── 4. MODELO A preenchido (real) — só datas/responsável; medições vazias ──
const realA = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-buffet-frio', mode: 'filled',
  referenceDate: '2026-10-17', period: 'custom', unitName: 'Cozinha Central', responsibleName: 'Maria Souza',
} });
ok('gerar A preenchido (real)', realA.status === 201, `status ${realA.status}`);
const realAContent = realA.data?.content ?? {};
ok('A real: responsável preenchido', realAContent.fields?.responsavel_preenchimento === 'Maria Souza', String(realAContent.fields?.responsavel_preenchimento));
ok('A real: medições vazias (nada inventado)', (realAContent.tables?.alimentos_tab?.rows ?? []).every((r) => r.temp1_11 == null));
ok('A real: demo false', realA.data?.demo === false);

// ── 5. MODELO A demo (simulação) ──────────────────────────────────────
const demoA = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-buffet-frio', mode: 'filled', demo: true,
  referenceDate: '2026-10-17', period: 'custom', unitName: 'Cozinha Central', responsibleName: 'Maria Souza',
} });
ok('gerar A demo', demoA.status === 201, `status ${demoA.status}`);
const demoAContent = demoA.data?.content ?? {};
const demoRows = demoAContent.tables?.alimentos_tab?.rows ?? [];
ok('A demo: 49 linhas preenchidas', demoRows.length === 49 && demoRows.every((r) => r.temp1_11 != null && r.temp1_18 != null),
  `${demoRows.filter((r) => r.temp1_11 != null && r.temp1_18 != null).length}/49`);
const statuses = demoRows.map((r) => r.status);
ok('A demo: classificações preenchidas (C/NC)', statuses.every((s) => ['C', 'NC'].includes(s)), [...new Set(statuses)].join(','));
ok('A demo: demo true persistido', demoA.data?.demo === true);
ok('A demo: nome marcado [SIMULAÇÃO]', /^\[SIMULAÇÃO\]/.test(demoA.data?.name ?? ''), demoA.data?.name);

// ── 6. Sem duplicatas na 2ª execução ──────────────────────────────────
const dup = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-buffet-frio', mode: 'filled', demo: true,
  referenceDate: '2026-10-17', period: 'custom', unitName: 'Cozinha Central', responsibleName: 'Maria Souza',
} });
ok('2ª geração mesma combinação → 409', dup.status === 409, `status ${dup.status}`);
// direção inversa: a PRIMEIRA criada é a preenchida; a em branco (mesma data) ainda é permitida
const realA2 = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-buffet-frio', mode: 'filled',
  referenceDate: '2026-10-19', period: 'custom', unitName: 'Cozinha Central', responsibleName: 'Maria Souza',
} });
ok('preenchida criada primeiro (outra data)', realA2.status === 201, `status ${realA2.status}`);
const blankA2 = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-buffet-frio', mode: 'blank',
  referenceDate: '2026-10-19', period: 'custom', unitName: 'Cozinha Central',
} });
ok('preenchida não bloqueia planilha em branco (mesma data)', blankA2.status === 201, `status ${blankA2.status}`);
if (realA2.status === 201) await api('DELETE', `/sheets/${realA2.data.id}`, { token });
if (blankA2.status === 201) await api('DELETE', `/sheets/${blankA2.data.id}`, { token });

// ── 7. Verificação pré-exportação ─────────────────────────────────────
const verifyReal = await api('GET', `/sheets/${realA.data.id}/verify`, { token });
ok('verify A real 200', verifyReal.status === 200, `status ${verifyReal.status}`);
ok('verify A real: tabela 0/49 esperada', verifyReal.data?.tables?.[0]?.expected === 49 && verifyReal.data?.tables?.[0]?.actual === 49);
ok('verify A real: pendências honestas (medições vazias)', (verifyReal.data?.pendingCount ?? 0) > 0 && verifyReal.data?.ok === false,
  `${verifyReal.data?.pendingCount} pendências`);
const verifyDemo = await api('GET', `/sheets/${demoA.data.id}/verify`, { token });
ok('verify A demo: ok=true', verifyDemo.data?.ok === true && (verifyDemo.data?.pendingCount ?? 1) === 0,
  `pending=${verifyDemo.data?.pendingCount}`);

// ── 8. MODELO B ───────────────────────────────────────────────────────
const blankB = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-diario-temperaturas-semana', mode: 'blank',
  referenceDate: '2026-10-12', referenceEndAt: '2026-10-18', period: 'weekly', unitName: 'Cozinha Central',
} });
ok('gerar B em branco', blankB.status === 201, `status ${blankB.status}`);
const blankBRows = blankB.data?.content?.tables?.equipamentos_tab?.rows ?? [];
ok('B em branco: 22 equipamentos', blankBRows.length === 22, `${blankBRows.length}`);
ok('B em branco: Câmara congelada → Congelamento', blankBRows[0]?.equipamento === 'Câmara congelada' && blankBRows[0]?.tipo === 'Congelamento');
ok('B em branco: Pista quente — buffet → Quente', blankBRows.some((r) => r.equipamento === 'Pista quente — buffet' && r.tipo === 'Quente'));
const blankBFields = blankB.data?.content?.fields ?? {};
ok('B em branco: data início/fim preenchidas', blankBFields.data_inicio === '2026-10-12' && blankBFields.data_fim === '2026-10-18',
  JSON.stringify({ data_inicio: blankBFields.data_inicio, data_fim: blankBFields.data_fim }));
const demoB = await api('POST', '/sheets', { token, body: {
  templateId: 'controle-diario-temperaturas-semana', mode: 'filled', demo: true,
  referenceDate: '2026-10-12', referenceEndAt: '2026-10-18', period: 'weekly', unitName: 'Cozinha Central', responsibleName: 'João Lima',
} });
ok('gerar B demo', demoB.status === 201, `status ${demoB.status}`);
const demoBRows = demoB.data?.content?.tables?.equipamentos_tab?.rows ?? [];
ok('B demo: medições preenchidas', demoBRows.length === 22 && demoBRows.every((r) => r.seg_manha != null && r.dom_noite != null));
const cong = demoBRows.find((r) => r.tipo === 'Congelamento');
const quente = demoBRows.find((r) => r.tipo === 'Quente');
ok('B demo: Câmara congelada → Congelamento e Pista quente → Quente', !!cong && !!quente);
const congOK = !!cong && ['seg_manha','seg_noite','ter_manha'].every((k) => cong[k] <= -12);
const quenteOK = !!quente && ['seg_manha','seg_noite','ter_manha'].every((k) => quente[k] >= 60);
ok('B demo: limites por tipo respeitados (Congelamento ≤ -12, Quente ≥ 60)', congOK && quenteOK,
  `cong=${JSON.stringify(cong && { a: cong.seg_manha, b: cong.seg_noite })} quente=${JSON.stringify(quente && { a: quente.seg_manha })}`);
ok('B demo: NC presentes (respeitando limites)', demoBRows.some((r) => r.status === 'NC') || demoBRows.some((r) => r.status_seg === 'NC'));

// ── 9. Exportações XLSX/PDF/CSV ───────────────────────────────────────
for (const fmt of ['xlsx', 'pdf', 'csv']) {
  const exp = await api('GET', `/sheets/${demoA.data.id}/export/${fmt}`, { token });
  const size = exp.data?.byteLength ?? 0;
  ok(`export ${fmt}: 200 e não vazio`, exp.status === 200 && size > 1000, `${size} bytes`);
  if (exp.status === 200) {
    const f = `/tmp/nutriguard-smoke/export-${fmt}.${fmt}`;
    const { writeFileSync, mkdirSync } = await import('node:fs');
    // o diretório pode não existir (ex.: /tmp limpo no boot) — sem ele o
    // writeFileSync lança ENOENT e o cleanup do final nunca roda
    mkdirSync('/tmp/nutriguard-smoke', { recursive: true });
    writeFileSync(f, Buffer.from(exp.data));
    if (fmt === 'csv') {
      const text = Buffer.from(exp.data).toString('utf8');
      ok('csv: marca de SIMULAÇÃO na 1ª linha', text.split('\n')[0].includes('SIMULAÇÃO'), text.split('\n')[0].slice(0, 60));
      ok('csv: dados de medição presentes', text.includes('Abóbora'));
    }
    if (fmt === 'xlsx') {
      const buf = Buffer.from(exp.data);
      ok('xlsx: assinatura PK zip', buf[0] === 0x50 && buf[1] === 0x4b);
    }
    if (fmt === 'pdf') {
      const buf = Buffer.from(exp.data);
      ok('pdf: assinatura %PDF', buf.slice(0, 5).toString() === '%PDF-');
    }
  }
}

// reabrir o XLSX gerado e conferir dados presentes (exceljs)
try {
  const { createRequire } = await import('node:module');
  const requireFromRepo = createRequire('/home/hk/projetos/nutriguard/apps/api/src/main.ts');
  const XLSX = requireFromRepo('exceljs');
  const wb = new XLSX.Workbook();
  await wb.xlsx.readFile('/tmp/nutriguard-smoke/export-xlsx.xlsx');
  const scan = (needle) => {
    for (const ws of wb.worksheets) {
      for (let r = 1; r <= 60; r++) for (let c = 1; c <= 30; c++) {
        const v = ws.getCell(r, c).value;
        if (v === needle || (typeof v === 'string' && needle !== null && v.includes(needle))) return true;
      }
    }
    return false;
  };
  ok('xlsx reaberto: alimento "Abóbora" presente', scan('Abóbora'));
  ok('xlsx reaberto: aviso de SIMULAÇÃO presente', scan('SIMULAÇÃO'));
} catch (e) {
  ok('xlsx reaberto com exceljs', false, String(e).slice(0, 120));
}

// ── 10. Logo: gerar com IA + remover ──────────────────────────────────
const profileBefore = await api('GET', '/companies/profile', { token });
const genLogo = await api('POST', '/companies/logo/generate', { token });
ok('logo gerado', genLogo.status === 201, `status ${genLogo.status}`);
ok('logo: key retornada', typeof genLogo.data?.logo === 'string' && genLogo.data.logo.length > 10);
const profileAfter = await api('GET', '/companies/profile', { token });
ok('logo persistido no perfil', profileAfter.data?.logo === genLogo.data?.logo);
const rmLogo = await api('DELETE', '/companies/logo', { token });
ok('logo removido', rmLogo.status === 200, `status ${rmLogo.status}`);
const profileEnd = await api('GET', '/companies/profile', { token });
ok('perfil sem logo após remover', profileEnd.data?.logo == null);
// restaura o estado anterior (se havia logo antes, nenhum: seed não tem)
if (profileBefore.data?.logo) { await api('PATCH', '/companies/logo', { token, body: { logo: profileBefore.data.logo } }); }

// ── Limpeza dos documentos de teste ───────────────────────────────────
for (const s of [blankA, realA, demoA, blankB, demoB]) {
  if (s.data?.id) { const d = await api('DELETE', `/sheets/${s.data.id}`, { token }); console.log(`  cleanup ${s.data.id}: ${d.status}`); }
}

console.log(failures === 0 ? '\nSMOKE: TUDO OK' : `\nSMOKE: ${failures} FALHA(S)`);
process.exit(failures === 0 ? 0 : 1);
