// Smoke test de BROWSER (Chromium headless via CDP) — visualização de PDF
// na aba Planilhas:
//   A) "Minhas Planilhas Salvas" (legado /api/excel): clicar 👁️ Ver num PDF
//      → modal com iframe blob e conteúdo %PDF.
//   B) Planilha nova (/sheets/:id): botão PDF → download de arquivo %PDF.
//
// Uso (API :3001, web :3333):
//   node scripts/browser-smoke-planilhas-pdf.mjs
// Limpa sessões do admin no final (dev local).

import { createRequire } from 'node:module';
import { readFileSync, existsSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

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

const BASE = 'http://localhost:3001/api/v1';
const WEB = 'http://localhost:3333';
const RUN = `smoke-ui-planpdf-${Date.now()}`;
const DL_DIR = `/tmp/planpdf-dl-${RUN}`;
mkdirSync(DL_DIR, { recursive: true });

let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── CDP client mínimo ───────────────────────────────────────────────
class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  async open() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  close() { this.ws.close(); }
}

async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', {
    expression, awaitPromise: true, returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result?.value;
}

async function queryNode(cdp, selector) {
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  return nodeId;
}

async function waitFor(cdp, expression, timeoutMs = 45000, label = 'condição') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if (await evalJS(cdp, expression)) return true;
    } catch { /* tenta de novo */ }
    await sleep(400);
  }
  throw new Error(`Timeout esperando: ${label}`);
}

// ── Preparação (API) ────────────────────────────────────────────────
const prisma = new PrismaClient();
const admin = await prisma.user.findUnique({ where: { email: 'admin@nutriguards.com.br' } });
await prisma.session.deleteMany({ where: { userId: admin.id } });

const login = await fetch(`${BASE}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@nutriguards.com.br', password: 'Admin@123' }),
}).then((r) => r.json());
const accessToken = login.accessToken ?? login.token ?? login.access_token;
const user = login.user ?? login.data?.user;
if (!accessToken) {
  console.log('❌ Falha no login da API — abortando');
  process.exit(1);
}
const authH = { authorization: `Bearer ${accessToken}` };

// A) PDF legado no MinIO (via /api/excel) para o teste de visualização
// Pré-limpeza: apaga PDFs de execuções anteriores que falharam antes da limpeza
const preLista = await fetch(`${WEB}/api/excel`, { headers: authH }).then((r) => r.json());
for (const item of (preLista?.planilhas ?? []).filter((i) => i.formato === 'pdf')) {
  await fetch(`${WEB}/api/excel?key=${encodeURIComponent(item.key)}`, { method: 'DELETE', headers: authH });
}
const pdfPost = await fetch(`${WEB}/api/excel`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...authH },
  body: JSON.stringify({ modeloEscolhedo: 'controle_diario', formato: 'pdf', nomeEmpresa: `UI ${RUN}` }),
});
ok('A: POST /api/excel gera PDF salvo', pdfPost.status === 200, `status ${pdfPost.status}`);
const listaRes = await fetch(`${WEB}/api/excel`, { headers: authH });
const listaData = await listaRes.json();
const pdfItem = (listaData?.planilhas ?? []).find((i) => i.formato === 'pdf');
ok('A: PDF listado em Minhas Planilhas', !!pdfItem, pdfItem?.nome);
if (!pdfItem) {
  await prisma.session.deleteMany({ where: { userId: admin.id } });
  process.exit(1);
}

// B) Planilha nova para o teste de exportação
// Pré-limpeza: remove sobras de execuções anteriores (mesmo template/data)
const previas = await fetch(`${BASE}/sheets?search=Unidade%20Smoke&limit=50`, { headers: authH }).then((r) => r.json());
for (const p of (previas?.data ?? [])) {
  await fetch(`${BASE}/sheets/${p.id}`, { method: 'DELETE', headers: authH });
}
const sheetPost = await fetch(`${BASE}/sheets`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...authH },
  body: JSON.stringify({
    templateId: 'controle-temperatura-equipamentos',
    mode: 'filled',
    referenceDate: '2026-11-08',
    unitName: 'Unidade Smoke',
    responsibleName: 'Resp Smoke',
  }),
});
const sheetData = await sheetPost.json();
const sheetId = sheetData?.id ?? sheetData?.data?.id;
ok('B: planilha nova criada via API', sheetPost.status === 201, `status ${sheetPost.status}, id ${sheetId}`);

// ── Chromium ────────────────────────────────────────────────────────
const CHROME = '/usr/bin/chromium';
const chrome = spawn(CHROME, [
  '--headless=new',
  '--remote-debugging-port=9224',
  `--user-data-dir=/tmp/chrome-${RUN}`,
  '--no-sandbox',
  '--disable-gpu',
  '--window-size=1280,900',
  'about:blank',
], { stdio: 'ignore' });
const killChrome = () => { try { chrome.kill('SIGKILL'); } catch {} };

let wsUrl = null;
for (let i = 0; i < 50 && !wsUrl; i++) {
  await sleep(300);
  try {
    const list = await fetch('http://127.0.0.1:9224/json/list').then((r) => r.json());
    wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? null;
  } catch { /* chromium ainda subindo */ }
}
if (!wsUrl) {
  console.log('❌ Chromium não subiu — abortando');
  killChrome();
  process.exit(1);
}

const cdp = new CDP(wsUrl);
await cdp.open();
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
await cdp.send('Browser.setDownloadBehavior', {
  behavior: 'allow', downloadPath: DL_DIR, eventsEnabled: true,
});
const goto = async (path) => {
  await cdp.send('Page.navigate', { url: `${WEB}${path}` });
  await waitFor(cdp, 'document.readyState === "complete"', 60000, `carregar ${path}`);
  await sleep(800);
};

// Status HTTP de cada chamada a /api/excel feita pela página
const excelStatuses = () =>
  cdp.events
    .filter((e) => e.method === 'Network.responseReceived' && e.params.response.url.includes('/api/excel'))
    .map((e) => ({ url: e.params.response.url.split('/api/excel')[1], status: e.params.response.status }));

try {
  // 1. Autentica e entra em /sheets
  await goto('/login');
  await evalJS(cdp, `
    localStorage.setItem('access_token', ${JSON.stringify(accessToken)});
    localStorage.setItem('user_data', ${JSON.stringify(JSON.stringify(user))});
  `);
  await goto('/sheets');
  await waitFor(cdp, `document.body.textContent.includes('Minhas Planilhas Salvas')`, 30000, 'card Minhas Planilhas');
  await waitFor(cdp, `document.body.textContent.includes(${JSON.stringify(pdfItem.nome)})`, 30000, 'item PDF na lista');
  ok('A: item PDF aparece em Minhas Planilhas Salvas', true);

  // 2. Clica 👁️ Ver no item PDF (o mais recente da lista)
  await evalJS(cdp, `
    (() => {
      const itens = Array.from(document.querySelectorAll('li')).filter(li => li.textContent.includes(${JSON.stringify(pdfItem.nome)}));
      const botoes = Array.from(itens[0]?.querySelectorAll('button') ?? []);
      botoes.find(b => b.textContent.includes('Ver'))?.click();
    })()
  `);
  try {
    await waitFor(cdp, `!!document.querySelector('canvas')`, 30000, 'canvas da prévia');
  } catch (e) {
    const modal = await evalJS(cdp, `document.body.textContent.slice(-800)`);
    console.log('  (debug) modal ao timeout do canvas:', JSON.stringify(modal));
    throw e;
  }
  ok('A: prévia PDF renderiza em canvas (pdf.js)', true);

  // 3. O canvas tem conteúdo real: pixels não-brancos + faixa azul-marinho
  //    do título do PDF (#1B365D) — prova que a planilha está visível.
  await waitFor(cdp, `
    (() => {
      const c = document.querySelector('canvas');
      if (!c || !c.width) return false;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let naoBranco = 0, navy = 0;
      for (let i = 0; i < d.length; i += 16) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r < 240 || g < 240 || b < 240) naoBranco++;
        if (b > r + 15 && b > g + 15 && b > 60) navy++;
      }
      return naoBranco > 100 && navy > 30;
    })()
  `, 30000, 'canvas com conteúdo renderizado');
  const pixels = await evalJS(cdp, `
    (() => {
      const c = document.querySelector('canvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let naoBranco = 0, navy = 0;
      for (let i = 0; i < d.length; i += 16) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r < 240 || g < 240 || b < 240) naoBranco++;
        if (b > r + 15 && b > g + 15 && b > 60) navy++;
      }
      return { w: c.width, h: c.height, naoBranco, navy };
    })()
  `);
  ok('A: canvas mostra a planilha (pixels não-brancos + faixa do título)',
    pixels.naoBranco > 100 && pixels.navy > 30, JSON.stringify(pixels));

  // 4. Navegação de páginas aparece quando há mais de uma página
  const nav = await evalJS(cdp, `document.body.textContent.includes(' / ')`);
  ok('A: indicador de página presente', nav);

  const statuses = excelStatuses();
  ok('A: GET /api/excel?key= respondeu 200', statuses.some((s) => s.status === 200), JSON.stringify(statuses.slice(-4)));

  // 5. Fecha a prévia
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Fechar')?.click()`);
  await waitFor(cdp, `!document.querySelector('canvas')`, 10000, 'fechar prévia');

  // ── B) Exportação de PDF da planilha nova ────────────────────────
  await goto(`/sheets/${sheetId}`);
  await waitFor(cdp, `Array.from(document.querySelectorAll('button')).some(b => b.textContent.trim() === 'PDF')`, 60000, 'botão PDF');
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'PDF').click()`);

  // toast de feedback (sonner fica ~4s visível — checar ANTES de esperar o download).
  // A planilha do smoke é criada vazia, então a verificação pré-exportação pode
  // disparar o toast de aviso ("Exportado com pendências") em vez do de sucesso.
  let toastOk = false;
  try {
    await waitFor(cdp, `document.body.textContent.includes('Exportação PDF concluída') || document.body.textContent.includes('Exportado com pendências')`, 20000, 'toast de exportação');
    toastOk = true;
  } catch {
    const snippet = await evalJS(cdp, `document.body.textContent.slice(-800)`);
    console.log('  (debug) fim do body:', JSON.stringify(snippet));
  }
  ok('B: toast de exportação PDF', toastOk);

  // espera o download cair no disco
  let dlFile = null;
  for (let i = 0; i < 60 && !dlFile; i++) {
    await sleep(500);
    const files = readdirSync(DL_DIR).filter((f) => !f.endsWith('.crdownload'));
    dlFile = files.find((f) => f.endsWith('.pdf')) ?? null;
  }
  ok('B: clique em PDF baixa um arquivo .pdf', !!dlFile, `arquivos: ${readdirSync(DL_DIR).join(', ')}`);
  if (dlFile) {
    const head = readFileSync(resolve(DL_DIR, dlFile)).subarray(0, 5).toString('ascii');
    ok('B: arquivo baixado é PDF válido', head === '%PDF-', `cabeçalho: ${head}`);
  }
} catch (err) {
  ok(`fluxo completo sem erros (${err.message})`, false);
} finally {
  // Limpeza SEMPRE executa, mesmo se uma asserção anterior falhar
  try {
    if (sheetId) await fetch(`${BASE}/sheets/${sheetId}`, { method: 'DELETE', headers: authH });
  } catch { /* ignora */ }
  try {
    if (pdfItem) await fetch(`${WEB}/api/excel?key=${encodeURIComponent(pdfItem.key)}`, { method: 'DELETE', headers: authH });
  } catch { /* ignora */ }
  cdp.close();
  killChrome();
  rmSync(DL_DIR, { recursive: true, force: true });
  await prisma.session.deleteMany({ where: { userId: admin.id } });
}

console.log(failures === 0 ? '\n✅ Browser smoke planilhas PDF passou' : `\n❌ ${failures} teste(s) falharam`);
process.exit(failures === 0 ? 0 : 1);
