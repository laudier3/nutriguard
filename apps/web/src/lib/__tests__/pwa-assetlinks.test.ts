import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Testes do Digital Asset Links (FASE 11/13): estrutura válida para TWA,
// package id obrigatório e placeholder explícito — NUNCA um fingerprint
// inventado (um valor falso faria o Google confiar em certificado errado).

const WEB_ROOT = join(import.meta.dirname, '../../..');
const assetlinksPath = join(WEB_ROOT, 'public/.well-known/assetlinks.json');
const docsPath = join(WEB_ROOT, '../../docs/pwa-playstore.md');

const assetlinks = JSON.parse(readFileSync(assetlinksPath, 'utf-8'));

describe('assetlinks.json — Digital Asset Links', () => {
  it('existe e é um JSON válido em /.well-known/', () => {
    expect(existsSync(assetlinksPath)).toBe(true);
    expect(Array.isArray(assetlinks)).toBe(true);
    expect(assetlinks.length).toBe(1);
  });

  it('usa o identificador Android obrigatório e a relação TWA correta', () => {
    expect(assetlinks[0].target.namespace).toBe('android_app');
    expect(assetlinks[0].target.package_name).toBe('br.com.nutriguards.app');
    expect(assetlinks[0].relation).toContain(
      'delegate_permission/common.handle_all_urls',
    );
  });

  it('NÃO contém fingerprint inventado — placeholder explícito até gerar o certificado', () => {
    const fingerprint = assetlinks[0].target.sha256_cert_fingerprints[0];
    // Um SHA-256 real tem 32 bytes em hex (com ou sem dois-pontos) —
    // o placeholder não pode passar por um por acidente.
    const looksLikeRealSha = /^([0-9a-f]{2}:){31}[0-9a-f]{2}$/i.test(fingerprint)
      || /^[0-9a-f]{64}$/i.test(fingerprint);
    expect(looksLikeRealSha, 'placeholder parece um SHA-256 real — proibido').toBe(false);
    expect(fingerprint).toMatch(/SUBSTITUA/i);
  });

  it('o procedimento de preenchimento está documentado', () => {
    expect(existsSync(docsPath)).toBe(true);
    const docs = readFileSync(docsPath, 'utf-8');
    expect(docs).toContain('br.com.nutriguards.app');
    expect(docs).toContain('SHA-256');
    expect(docs).toContain('SUBSTITUA');
    expect(docs).toContain('pwabuilder.com');
  });
});
