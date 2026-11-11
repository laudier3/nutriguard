import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Contratos estruturais da correção de responsividade mobile:
// verifica no código-fonte as regras que garantem (1) chat acima da
// bottom nav com safe areas, (2) diálogos/dropdowns dentro da viewport,
// (3) quebras de linha em cabeçalhos e (4) ausência de band-aids
// overflow-x:hidden. As medições de viewport real ficam no sweep
// puppeteer (scripts/pw-tester/sweep*.cjs).

const WEB_ROOT = join(import.meta.dirname, '../../..');

const chatWidget = readFileSync(join(WEB_ROOT, 'src/components/chat/chat-widget.tsx'), 'utf-8');
const dialog = readFileSync(join(WEB_ROOT, 'src/components/ui/dialog.tsx'), 'utf-8');
const dropdown = readFileSync(join(WEB_ROOT, 'src/components/ui/dropdown-menu.tsx'), 'utf-8');
const pageHeader = readFileSync(join(WEB_ROOT, 'src/components/ui/page-header.tsx'), 'utf-8');
const topHeader = readFileSync(join(WEB_ROOT, 'src/components/shared/header.tsx'), 'utf-8');
const globalsCss = readFileSync(join(WEB_ROOT, 'src/app/globals.css'), 'utf-8');
const appLayout = readFileSync(join(WEB_ROOT, 'src/app/(app)/layout.tsx'), 'utf-8');

describe('chat flutuante × bottom nav', () => {
  it('FAB fica acima da nav (56px + 12px de folga) com safe-area e âncora desktop', () => {
    expect(chatWidget).toContain('bottom-[calc(env(safe-area-inset-bottom,0px)+4.25rem)]');
    expect(chatWidget).toContain('lg:bottom-6');
  });

  it('painel aberto respeita a viewport (max-h com dvh) e safe area superior', () => {
    expect(chatWidget).toContain('sm:max-h-[calc(100dvh-7rem)]');
    expect(chatWidget).toContain('[padding-top:env(safe-area-inset-top,0px)]');
    expect(chatWidget).toContain('sm:bottom-[calc(env(safe-area-inset-bottom,0px)+8.25rem)]');
  });

  it('rodapé do input tem padding de safe area (teclado não esconde o campo)', () => {
    expect(chatWidget).toContain('pb-[max(env(safe-area-inset-bottom,0px),0.75rem)]');
  });
});

describe('diálogos e dropdowns dentro da viewport', () => {
  it('DialogContent usa largura/altura máximas relativas à viewport com rolagem interna', () => {
    expect(dialog).toContain('w-[calc(100vw-2rem)]');
    expect(dialog).toContain('max-h-[calc(100dvh-2rem)]');
    expect(dialog).toContain('overflow-y-auto');
  });

  it('DropdownMenuContent limita largura e altura à viewport', () => {
    expect(dropdown).toContain('collisionPadding={8}');
    expect(dropdown).toContain('max-w-[calc(100vw-1rem)]');
    expect(dropdown).toContain('max-h-[var(--radix-dropdown-menu-content-available-height)]');
  });
});

describe('cabeçalhos e meta-linhas sem overflow', () => {
  it('PageHeader quebra título e botões de ação em telas pequenas', () => {
    expect(pageHeader).toContain('min-w-0');
    expect(pageHeader).toContain('break-words');
    expect(pageHeader).toContain('flex flex-wrap items-center gap-3');
  });

  it('header do app permite o grupo de busca encolher (min-w-0 + truncate)', () => {
    expect(topHeader).toContain('flex items-center gap-3 flex-1 max-w-xl min-w-0');
    expect(topHeader).toContain('flex-1 min-w-0 truncate text-left');
  });

  it('ações de hover escondidas permanecem visíveis em telas touch', () => {
    expect(globalsCss).toContain('touch-always-visible');
    expect(globalsCss).toMatch(/pointer:\s*coarse/);
  });
});

describe('sem band-aids de overflow', () => {
  it('globals.css não esconde rolagem horizontal (correção é estrutural)', () => {
    expect(globalsCss).not.toMatch(/overflow-x\s*:\s*hidden/);
  });

  it('main reserva espaço para a bottom nav + safe area', () => {
    expect(appLayout).toContain('pb-[calc(env(safe-area-inset-bottom,0px)+104px)]');
  });
});
