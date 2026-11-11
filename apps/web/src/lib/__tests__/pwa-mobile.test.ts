import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Testes da experiência mobile (FASE 7): bottom navigation, safe areas,
// alvos de toque e acessibilidade de movimento — validações de fonte.

const WEB_ROOT = join(import.meta.dirname, '../../..');

const globalsCss = readFileSync(join(WEB_ROOT, 'src/app/globals.css'), 'utf-8');
const bottomNav = readFileSync(
  join(WEB_ROOT, 'src/components/shared/bottom-nav.tsx'),
  'utf-8',
);
const appLayout = readFileSync(
  join(WEB_ROOT, 'src/app/(app)/layout.tsx'),
  'utf-8',
);

describe('Bottom navigation mobile', () => {
  it('existe como componente próprio e só aparece no mobile', () => {
    expect(existsSync(join(WEB_ROOT, 'src/components/shared/bottom-nav.tsx'))).toBe(true);
    expect(bottomNav).toContain('lg:hidden');
    expect(bottomNav).toContain('fixed bottom-0');
  });

  it('tem áreas de toque ≥ 44px (min-h-14 = 56px)', () => {
    expect(bottomNav).toContain('min-h-14');
  });

  it('preserva o acesso a todas as funcionalidades pelo botão Menu', () => {
    expect(bottomNav).toContain('Menu');
    expect(bottomNav).toContain('setOpen(true)');
  });

  it('respeita a safe area inferior (barra de gestos Android)', () => {
    expect(bottomNav).toContain('env(safe-area-inset-bottom');
  });

  it('está integrada ao layout do app e o conteúdo não fica coberto', () => {
    expect(appLayout).toContain('<BottomNav />');
    // Padding inferior do main acomoda a barra + safe area
    expect(appLayout).toContain('env(safe-area-inset-bottom,0px)+104px');
  });
});

describe('CSS mobile e acessibilidade', () => {
  it('alvos de toque confortáveis em telas touch pequenas', () => {
    expect(globalsCss).toContain('pointer: coarse');
    expect(globalsCss).toContain('.touch-target');
    expect(globalsCss).toContain('min-height: 44px');
  });

  it('respeita prefers-reduced-motion', () => {
    expect(globalsCss).toContain('prefers-reduced-motion: reduce');
  });

  it('safe areas são usadas no layout geral', () => {
    // aplicadas no layout do app (padding do main) e na bottom nav —
    // verificado acima; aqui confirmamos o viewport-fit: cover do layout
    // raiz, que permite os env() alcançarem o notch/barra de gestos.
    const rootLayout = readFileSync(join(WEB_ROOT, 'src/app/layout.tsx'), 'utf-8');
    expect(rootLayout).toContain("viewportFit: 'cover'");
  });

  it('desktop preservado — sidebar continua lg:block', () => {
    expect(appLayout).toContain('hidden lg:block');
  });
});
