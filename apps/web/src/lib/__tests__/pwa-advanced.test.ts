import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Testes da Missão C — integração avançada de PWA (nível de contrato):
// - manifest: apenas membros reais/standardizados (nada inventado) e rotas
//   de ação realmente existentes no código;
// - sw.js: handlers de sync/periodicsync que NUNCA tocam dados sensíveis
//   (sem credenciais, sem chamadas de API, apenas recursos públicos);
// - lib pwa-advanced: feature detection em todos os recursos, arquivo
//   recebido apenas com preview local (sem upload), protocolo apenas
//   exibido (nunca executado);
// - rotas /share-target, /file-handler e /quick-note existem.

const WEB_ROOT = join(import.meta.dirname, '../../..');
const PUBLIC_DIR = join(WEB_ROOT, 'public');

const manifest = JSON.parse(
  readFileSync(join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf-8'),
);
const sw = readFileSync(join(PUBLIC_DIR, 'sw.js'), 'utf-8');
const pwaAdvanced = readFileSync(
  join(import.meta.dirname, '../pwa-advanced.ts'),
  'utf-8',
);

/** Remove comentários para as asserções negativas não baterem na
 *  documentação do próprio arquivo ("nunca enviado ao servidor" etc.). */
function codeOnly(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

// ── Manifest: membros reais, nada inventado ────────────────────────────
const KNOWN_MANIFEST_MEMBERS = new Set([
  'id', 'name', 'short_name', 'description', 'start_url', 'scope',
  'display', 'display_override', 'orientation', 'background_color',
  'theme_color', 'lang', 'dir', 'categories', 'prefer_related_applications',
  'launch_handler', 'icons', 'screenshots', 'shortcuts',
  // Missão C — membros standardizados (W3C/Chromium):
  'share_target', 'file_handlers', 'protocol_handlers', 'note_taking',
]);

describe('manifest — integração avançada (Missão C)', () => {
  it('só usa membros reais do manifest (nada de propriedades inventadas)', () => {
    for (const key of Object.keys(manifest)) {
      expect(KNOWN_MANIFEST_MEMBERS.has(key), `membro desconhecido: ${key}`).toBe(true);
    }
  });

  it('share_target usa GET e aponta para a rota real /share-target', () => {
    expect(manifest.share_target?.action).toBe('/share-target');
    expect(manifest.share_target?.method).toBe('GET');
    expect(manifest.share_target?.params?.title).toBe('title');
    expect(manifest.share_target?.params?.text).toBe('text');
    expect(manifest.share_target?.params?.url).toBe('url');
    expect(existsSync(join(WEB_ROOT, 'src/app/share-target/page.tsx'))).toBe(true);
  });

  it('file_handlers só aceita PDF e aponta para a rota real /file-handler', () => {
    expect(manifest.file_handlers?.length).toBeGreaterThanOrEqual(1);
    const handler = manifest.file_handlers[0];
    expect(handler.action).toBe('/file-handler');
    expect(Object.keys(handler.accept)).toEqual(['application/pdf']);
    expect(handler.accept['application/pdf']).toContain('.pdf');
    expect(existsSync(join(WEB_ROOT, 'src/app/file-handler/page.tsx'))).toBe(true);
  });

  it('protocol_handlers usa o prefixo obrigatório web+ e fica na própria origem', () => {
    expect(manifest.protocol_handlers?.length).toBeGreaterThanOrEqual(1);
    const handler = manifest.protocol_handlers[0];
    expect(handler.protocol.startsWith('web+')).toBe(true);
    expect(handler.url.startsWith('/')).toBe(true);
    expect(handler.url.includes('%s')).toBe(true);
  });

  it('note_taking aponta para a rota real /quick-note', () => {
    expect(manifest.note_taking?.new_note_url).toBe('/quick-note');
    expect(existsSync(join(WEB_ROOT, 'src/app/quick-note/page.tsx'))).toBe(true);
  });

  it('display_override mantém standalone como fallback e inclui window-controls-overlay', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.display_override).toContain('window-controls-overlay');
    expect(manifest.display_override).toContain('standalone');
  });

  it('não declara widgets/edge side panel/tabbed display (sem padrão web)', () => {
    const raw = JSON.stringify(manifest).toLowerCase();
    expect(raw).not.toContain('widget');
    expect(raw).not.toContain('side_panel');
    expect(raw).not.toContain('side panel');
    expect(raw).not.toContain('tabbed');
  });
});

// ── Service Worker: sync/periodicsync seguros ──────────────────────────
describe('sw.js — sync e periodic sync (Missão C)', () => {
  it('tem handlers de sync e periodicsync com as tags registradas pela página', () => {
    expect(sw).toContain("self.addEventListener('sync'");
    expect(sw).toContain("event.tag !== 'nutriguards-revalidate'");
    expect(sw).toContain("self.addEventListener('periodicsync'");
    expect(sw).toContain("event.tag !== 'nutriguards-refresh'");
  });

  it('revalida apenas recursos públicos da própria origem (lista fechada)', () => {
    expect(sw).toContain('const REVALIDATE_URLS = [OFFLINE_URL, ');
    expect(sw).toContain("fetch(path, { cache: 'no-store' })");
    // Nada de tokens/Authorization/credenciais no SW
    expect(sw).not.toMatch(/localStorage|sessionStorage|Authorization|Bearer/i);
    // A seção de Background/Periodic Sync revalida SOMENTE recursos
    // públicos (a lista fechada) — nada de chamadas à API de dados do
    // usuário. (O cache de GETs da API é outra seção, network-first,
    // do item 2 dos diferenciais — fora do escopo dos syncs.)
    const syncSection = sw.slice(sw.indexOf('const REVALIDATE_URLS'));
    expect(syncSection).not.toMatch(/api\/v1|\/api\//);
  });

  it('avisou as abas ao concluir a sincronização (feedback real)', () => {
    expect(sw).toContain("postMessage({ type: 'SYNC_COMPLETED'");
  });
});

// ── Lib pwa-advanced: feature detection + segurança ────────────────────
describe('pwa-advanced.ts — feature detection e segurança', () => {
  it('faz feature detection em todos os recursos (sem exceção lançada)', () => {
    expect(pwaAdvanced).toContain("'sync' in reg");
    expect(pwaAdvanced).toContain("'periodicSync' in reg");
    expect(pwaAdvanced).toContain('launchQueue');
    expect(pwaAdvanced).toContain('typeof launchQueue.setConsumer !== \'function\'');
    expect(pwaAdvanced).toContain('windowControlsOverlay');
    expect(pwaAdvanced).toContain('supportsNewNote');
  });

  it('arquivo recebido via file handler NUNCA é enviado ao servidor', () => {
    const code = codeOnly(pwaAdvanced);
    // Não pode haver FormData/upload/fetch de arquivo no código real
    expect(code).not.toMatch(/FormData|upload|\.send\(/i);
    expect(code).not.toMatch(/fetch\(/);
    // Limite de tamanho + validação de tipo antes de guardar em memória
    expect(code).toContain('MAX_PREVIEW_BYTES');
    expect(code).toContain("application/pdf");
  });

  it('protocolo web+nutriguards é apenas exibido, nunca executado', () => {
    const code = codeOnly(pwaAdvanced);
    // Limita o conteúdo a texto puro de 500 caracteres e remove da URL
    expect(code).toContain('target.slice(0, 500)');
    expect(code).toContain("searchParams.delete('via-protocol')");
    // Não pode existir eval/exec/atribuição de HTML a partir do protocolo
    expect(code).not.toMatch(/eval|innerHTML|document\.write/);
  });

  it('compartilhamento fica em sessionStorage com limite e consumo único', () => {
    expect(pwaAdvanced).toContain('share_target_pending');
    expect(pwaAdvanced).toContain('text.slice(0, 5000)');
    expect(pwaAdvanced).toContain('removeItem');
  });

  it('periodic sync respeita a permissão do usuário (denied nunca é contornado)', () => {
    expect(pwaAdvanced).toContain('periodic-background-sync');
    expect(pwaAdvanced).toContain("status.state === 'denied'");
    expect(pwaAdvanced).toContain("'NotAllowedError'");
  });
});

// ── Integração com o chat: prefill vem do share target e exige ação do usuário ──
describe('chat + share target (Missão C)', () => {
  it('o chat consome o texto compartilhado apenas quando autenticado (widget visível)', () => {
    const chatWidget = readFileSync(
      join(WEB_ROOT, 'src/components/chat/chat-widget.tsx'),
      'utf-8',
    );
    expect(chatWidget).toContain('consumeSharedText');
    expect(chatWidget).toContain('setInput(shared)');
    expect(chatWidget).toContain('open()');
    // O envio real continua no handleSend (toque do usuário) — nada automático
    expect(chatWidget).toContain('handleSend');
  });

  it('a rota /share-target guarda o texto em sessionStorage e redireciona', () => {
    const page = readFileSync(
      join(WEB_ROOT, 'src/app/share-target/page.tsx'),
      'utf-8',
    );
    expect(page).toContain('stashSharedText');
    expect(page).toContain("router.replace('/dashboard')");
  });
});
