import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Testes do Web App Manifest (FASE 2/13): valida campos obrigatórios,
// rotas reais e arquivos de ícone/screenshot realmente existentes com as
// dimensões corretas (sem depender de lib de imagem — lê o header PNG).

const WEB_ROOT = join(import.meta.dirname, '../../..');
const PUBLIC_DIR = join(WEB_ROOT, 'public');

const manifest = JSON.parse(
  readFileSync(join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf-8'),
);

/** Lê largura/altura do cabeçalho IHDR de um PNG. */
function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function routeExists(url: string): boolean {
  const segment = url.replace(/^\//, '').split('/')[0];
  return existsSync(join(WEB_ROOT, 'src/app/(app)', segment));
}

describe('manifest.webmanifest', () => {
  it('é um JSON com identificação e idioma corretos', () => {
    expect(manifest.name).toBe('NutriGuards — Gestão de Segurança Alimentar');
    expect(manifest.short_name).toBe('NutriGuards');
    expect(manifest.id).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.lang).toBe('pt-BR');
    expect(manifest.dir).toBe('ltr');
    expect(manifest.categories.length).toBeGreaterThan(0);
    expect(manifest.description.length).toBeGreaterThan(20);
  });

  it('abre em modo standalone com start_url de rota real', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.display_override).toContain('standalone');
    expect(routeExists(manifest.start_url)).toBe(true);
  });

  it('usa as cores reais da identidade visual', () => {
    // --primary e --background do globals.css (tema claro)
    expect(manifest.theme_color).toBe('#059669');
    expect(manifest.background_color).toBe('#faf8f5');
  });

  it('todos os ícones existem com dimensões e purpose corretos', () => {
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
    for (const icon of manifest.icons) {
      const file = join(PUBLIC_DIR, icon.src.replace(/^\//, ''));
      expect(existsSync(file), `ícone ausente: ${icon.src}`).toBe(true);
      const [w, h] = icon.sizes.split('x').map(Number);
      const actual = pngSize(file);
      expect(actual.width).toBe(w);
      expect(actual.height).toBe(h);
      if (icon.purpose === 'maskable') {
        // Maskable precisa existir em 192 e 512
        expect([192, 512]).toContain(w);
      }
    }
    const maskable = manifest.icons.filter((i: { purpose?: string }) => i.purpose === 'maskable');
    expect(maskable.length).toBeGreaterThanOrEqual(2);
    const any = manifest.icons.filter((i: { purpose?: string }) => i.purpose === 'any');
    expect(any.length).toBeGreaterThanOrEqual(2);
  });

  it('shortcuts apontam apenas para rotas reais com ícones existentes', () => {
    expect(manifest.shortcuts.length).toBeGreaterThanOrEqual(2);
    for (const s of manifest.shortcuts) {
      expect(routeExists(s.url), `rota inexistente: ${s.url}`).toBe(true);
      for (const icon of s.icons) {
        expect(existsSync(join(PUBLIC_DIR, icon.src.replace(/^\//, '')))).toBe(true);
      }
    }
  });

  it('screenshots são capturas reais com dimensões corretas', () => {
    expect(manifest.screenshots.length).toBeGreaterThanOrEqual(2);
    for (const shot of manifest.screenshots) {
      const file = join(PUBLIC_DIR, shot.src.replace(/^\//, ''));
      expect(existsSync(file), `screenshot ausente: ${shot.src}`).toBe(true);
      const [w, h] = shot.sizes.split('x').map(Number);
      const actual = pngSize(file);
      expect(actual.width).toBe(w);
      expect(actual.height).toBe(h);
    }
  });
});
