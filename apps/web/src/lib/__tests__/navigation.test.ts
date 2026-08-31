import { describe, it, expect } from 'vitest';
import { shouldTrackLink } from '../navigation';

// Âncora mínima com as propriedades usadas pelo shouldTrackLink
const anchor = (opts: { href?: string; target?: string; download?: boolean } = {}) =>
  ({
    getAttribute: (name: string) => (name === 'href' ? (opts.href ?? null) : null),
    hasAttribute: (name: string) => (name === 'download' ? !!opts.download : false),
    target: opts.target ?? '',
  }) as HTMLAnchorElement;

describe('shouldTrackLink', () => {
  it('rastreia links internos', () => {
    expect(shouldTrackLink(anchor({ href: '/dashboard' }))).toBe(true);
    expect(shouldTrackLink(anchor({ href: '/configuracoes?tab=geral' }))).toBe(true);
  });

  it('ignora âncoras e links sem href', () => {
    expect(shouldTrackLink(anchor({ href: '#secao' }))).toBe(false);
    expect(shouldTrackLink(anchor({}))).toBe(false);
  });

  it('ignora links externos (http, https e protocolo relativo)', () => {
    expect(shouldTrackLink(anchor({ href: 'https://exemplo.com' }))).toBe(false);
    expect(shouldTrackLink(anchor({ href: 'http://exemplo.com' }))).toBe(false);
    expect(shouldTrackLink(anchor({ href: '//exemplo.com' }))).toBe(false);
  });

  it('ignora mailto e tel', () => {
    expect(shouldTrackLink(anchor({ href: 'mailto:suporte@nutriguards.com.br' }))).toBe(false);
    expect(shouldTrackLink(anchor({ href: 'tel:+5511999998888' }))).toBe(false);
  });

  it('ignora links com download', () => {
    expect(shouldTrackLink(anchor({ href: '/relatorio.pdf', download: true }))).toBe(false);
  });

  it('ignora links que abrem em nova aba', () => {
    expect(shouldTrackLink(anchor({ href: '/documentacao', target: '_blank' }))).toBe(false);
  });
});
