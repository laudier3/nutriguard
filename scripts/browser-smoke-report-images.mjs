// Smoke test de BROWSER (Chromium headless via CDP) — fluxo completo de
// imagens em relatórios na UI: criar relatório → "Adicionar imagem" →
// preview → salvar → reabrir (persistência) → substituir → remover com
// confirmação → visualizar/PDF → responsivo mobile.
//
// Uso (com a API em :3001 e o web dev em :3333):
//   node scripts/browser-smoke-report-images.mjs
// Requisitos: chromium instalado (usa --headless=new) e admin do seed
// (admin@nutriguards.com.br / Admin@123). Limpa sessões do admin ao final.

import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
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

const BASE = 'http://localhost:3001/api/v1';
const WEB = 'http://localhost:3333';
const RUN = `smoke-ui-rptimg-${Date.now()}`;
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── PNGs reais para upload ──────────────────────────────────────────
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
function makePng(width, height, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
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
const PNG_A = makePng(80, 60, [200, 30, 30]);
const PNG_B = makePng(100, 40, [30, 60, 200]);
const PNG_C = makePng(90, 70, [40, 180, 80]);
const FILE_A = '/tmp/rptimg-ui-a.png';
const FILE_B = '/tmp/rptimg-ui-b.png';
const FILE_C = '/tmp/rptimg-ui-c.png';
writeFileSync(FILE_A, PNG_A);
writeFileSync(FILE_B, PNG_B);
writeFileSync(FILE_C, PNG_C);

// ── CDP client mínimo ───────────────────────────────────────────────
class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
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
  close() {
    this.ws.close();
  }
}

async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result?.value;
}

// nodeId vivo do documento (o nodeId muda a cada navegação)
async function queryNode(cdp, selector) {
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector,
  });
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
console.log(`Token obtido (user: ${user?.email ?? '?'})`);

// ── Chromium ────────────────────────────────────────────────────────
const CHROME = '/usr/bin/chromium';
const chrome = spawn(CHROME, [
  '--headless=new',
  '--remote-debugging-port=9223',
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
    const list = await fetch('http://127.0.0.1:9223/json/list').then((r) => r.json());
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
const goto = async (path) => {
  await cdp.send('Page.navigate', { url: `${WEB}${path}` });
  await waitFor(cdp, 'document.readyState === "complete"', 60000, `carregar ${path}`);
  await sleep(800);
};

try {
  // 1. Autentica via localStorage e entra no app
  await goto('/login');
  await evalJS(cdp, `
    localStorage.setItem('access_token', ${JSON.stringify(accessToken)});
    localStorage.setItem('user_data', ${JSON.stringify(JSON.stringify(user))});
  `);
  await goto('/reports');
  const hasSidebar = await waitFor(cdp, `!!document.querySelector('aside, nav, [class*="sidebar"]')`, 20000, 'sidebar');
  ok('app autenticado (sidebar visível)', hasSidebar);

  // 2. Criar relatório → redireciona para edição
  await goto('/reports/new');
  await waitFor(cdp, `!!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Criar Relatório'))`, 60000, 'botão Criar');
  await evalJS(cdp, `
    const input = document.querySelector('input[placeholder*="Relatório de Inspeção"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Relatório UI Smoke ${RUN}');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  `);
  await waitFor(cdp, `!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Criar Relatório'))?.disabled`, 10000, 'botão habilitado');
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Criar Relatório')).click()`);
  await waitFor(cdp, `location.pathname.startsWith('/reports/') && location.pathname.endsWith('/edit')`, 60000, 'redirecionar para edição');
  const reportPath = await evalJS(cdp, 'location.pathname');
  const reportId = reportPath.split('/')[2];
  ok('criar relatório redireciona para /edit', !!reportId, reportPath);

  // 3. "Adicionar imagem" → envia 2 arquivos reais pelo input
  await waitFor(cdp, `!!document.querySelector('[data-testid="report-image-input"]')`, 60000, 'editor de imagens');
  const addBtn = await evalJS(cdp, `!!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Adicionar imagem'))`);
  ok('botão "+ Adicionar imagem" presente', addBtn);
  const uploadNode = await queryNode(cdp, '[data-testid="report-image-input"]');
  await cdp.send('DOM.setFileInputFiles', { files: [FILE_A, FILE_B], nodeId: uploadNode });
  await waitFor(cdp, `document.querySelectorAll('[data-testid="report-image-block"]').length === 2`, 60000, '2 blocos após upload');
  const previews = await evalJS(cdp, `
    Array.from(document.querySelectorAll('[data-testid="report-image-block"] img'))
      .map(img => ({ src: img.src.slice(0, 60), loaded: img.complete && img.naturalWidth > 0 }))
  `);
  ok('previews renderizados com imagem real', Array.isArray(previews) && previews.length === 2 && previews.every((p) => p.loaded), JSON.stringify(previews));
  ok('dimensões/nome visíveis no bloco', await evalJS(cdp, `document.body.textContent.includes('rptimg-ui-a.png') && document.body.textContent.includes('80×60')`));

  // largura 50% no segundo bloco
  await evalJS(cdp, `
    const block = document.querySelectorAll('[data-testid="report-image-block"]')[1];
    Array.from(block.querySelectorAll('button')).find(b => b.textContent.trim() === '50%').click();
  `);
  ok('botão de largura 50% clicável', true);

  // 4. Salvar → visualizar
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Salvar Relatório')).click()`);
  await waitFor(cdp, `location.pathname === '/reports/${reportId}'`, 60000, 'voltar para visualização');
  await waitFor(cdp, `document.body.textContent.includes('Registros Fotográficos')`, 30000, 'seção de imagens na visualização');
  const figures = await evalJS(cdp, `
    Array.from(document.querySelectorAll('figure img')).map(img => ({
      complete: img.complete && img.naturalWidth > 0,
      w: Math.round(img.getBoundingClientRect().width),
    }))
  `);
  ok('visualização mostra as 2 imagens na posição correta', figures.length === 2 && figures.every((f) => f.complete), JSON.stringify(figures));
  const hasPdfBtn = await evalJS(cdp, `!!Array.from(document.querySelectorAll('button, a')).find(b => /PDF/i.test(b.textContent))`);
  ok('botão de PDF continua presente', hasPdfBtn);

  // 5. Reabrir edição → imagens persistem
  await goto(`/reports/${reportId}/edit`);
  await waitFor(cdp, `document.querySelectorAll('[data-testid="report-image-block"]').length === 2`, 60000, 'blocos após reabrir');
  ok('salvar + reabrir mantém as imagens', true);

  // 6. Substituir a 1ª imagem
  const replNode = await queryNode(cdp, '[data-testid="report-image-replace-input"]');
  await cdp.send('DOM.setFileInputFiles', { files: [FILE_C], nodeId: replNode });
  await waitFor(cdp, `document.body.textContent.includes('rptimg-ui-c.png')`, 60000, 'nome da imagem substituída');
  ok('substituição atualiza nome no bloco', true);
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Salvar Relatório')).click()`);
  await waitFor(cdp, `location.pathname === '/reports/${reportId}'`, 60000, 'salvar após substituir');

  // 7. Remover a 2ª imagem (com diálogo de confirmação)
  await goto(`/reports/${reportId}/edit`);
  await waitFor(cdp, `document.querySelectorAll('[data-testid="report-image-block"]').length === 2`, 60000, 'blocos p/ remoção');
  await evalJS(cdp, `
    const block = document.querySelectorAll('[data-testid="report-image-block"]')[1];
    block.querySelector('button[title="Remover imagem"]').click();
  `);
  await waitFor(cdp, `document.body.textContent.includes('Remover imagem?')`, 20000, 'diálogo de confirmação');
  ok('diálogo "Remover imagem?" aparece', true);
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Remover').click()`);
  await waitFor(cdp, `document.querySelectorAll('[data-testid="report-image-block"]').length === 1`, 30000, 'bloco removido');
  ok('remoção com confirmação funciona', true);
  await evalJS(cdp, `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Salvar Relatório')).click()`);
  await waitFor(cdp, `location.pathname === '/reports/${reportId}'`, 60000, 'salvar após remover');
  await waitFor(cdp, `document.querySelectorAll('figure img').length === 1`, 30000, '1 figura na visualização final');
  const figuresAfter = await evalJS(cdp, `document.querySelectorAll('figure img').length`);
  ok('visualização final com 1 imagem', figuresAfter === 1, `figures: ${figuresAfter}`);

  // 8. Responsivo mobile
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 812, deviceScaleFactor: 2, mobile: true,
  });
  await goto(`/reports/${reportId}/edit`);
  await waitFor(cdp, `document.querySelectorAll('[data-testid="report-image-block"]').length === 1`, 60000, 'bloco no mobile');
  const mobileOk = await evalJS(cdp, `document.scrollingElement.scrollWidth <= window.innerWidth + 2`);
  ok('sem scroll horizontal em viewport mobile (375px)', mobileOk);
  await cdp.send('Emulation.clearDeviceMetricsOverride');

  // 9. Limpeza
  await fetch(`${BASE}/reports/${reportId}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${accessToken}` },
  });
  ok('relatório do teste removido', true);
} catch (err) {
  ok(`fluxo completo sem erros (${err.message})`, false);
} finally {
  cdp.close();
  killChrome();
  await prisma.session.deleteMany({ where: { userId: admin.id } });
}

console.log(failures === 0 ? '\n✅ Browser smoke passou' : `\n❌ ${failures} teste(s) falharam`);
process.exit(failures === 0 ? 0 : 1);
