import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Testes do Service Worker (FASE 5/12/13): estratégias de cache,
// segurança (nada de dados privados/API/tokens) e fallback offline.
// Validação em nível de código — as estratégias são verificadas pelas
// estruturas exatas do sw.js.

const sw = readFileSync(
  join(import.meta.dirname, '../../../public/sw.js'),
  'utf-8',
);

describe('sw.js — cache e offline', () => {
  it('versiona o cache e faz limpeza dos antigos na ativação', () => {
    const version = sw.match(/const CACHE = 'nutriguards-v(\d+)'/);
    expect(version).not.toBeNull();
    expect(Number(version![1])).toBeGreaterThanOrEqual(3);
    expect(sw).toContain("key.startsWith('nutriguards-')");
    expect(sw).toContain('caches.delete(key)');
  });

  it('pré-cacheia a página offline e um ícone no install', () => {
    expect(sw).toContain("cache.addAll([OFFLINE_URL, '/icons/icon-192.png'])");
  });

  it('navegações são network-first com fallback offline', () => {
    expect(sw).toContain("request.mode === 'navigate'");
    expect(sw).toContain('fetch(request).catch');
    expect(sw).toContain('caches.match(OFFLINE_URL)');
  });

  it('assets versionados do Next são cache-first com atualização em background', () => {
    expect(sw).toContain("url.pathname.startsWith('/_next/static/')");
    expect(sw).toContain('cache.put(request, response.clone())');
  });

  it('suporta o fluxo de atualização (SKIP_WAITING) controlado pela página', () => {
    expect(sw).toContain("event.data.type === 'SKIP_WAITING'");
    expect(sw).toContain('self.skipWaiting()');
  });
});

describe('sw.js — segurança (nada de dados privados)', () => {
  it('não intercepta nada além de GET', () => {
    expect(sw).toContain("request.method !== 'GET'");
  });

  it('só intercepta requisições da própria origem', () => {
    expect(sw).toContain('url.origin !== self.location.origin');
  });

  it('nunca cacheia chamadas de API privada (/api)', () => {
    expect(sw).not.toContain('/api');
  });

  it('não armazena cookies, tokens ou credenciais', () => {
    expect(sw).not.toContain('credentials');
    expect(sw).not.toMatch(/localStorage|sessionStorage|indexedDB/i);
  });

  it('não interfere em uploads e downloads (apenas GET)', () => {
    // A cláusula de saída para não-GET cobre POST/PUT/DELETE (uploads)
    // e as navegações/downloads de arquivos passam por network-first.
    expect(sw).toContain('if (request.method !== \'GET\') return;');
  });
});
