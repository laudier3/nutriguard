import { describe, expect, it } from 'vitest';

import { sanitizarUsuario, validarKey } from '@/lib/planilhasStorage';

describe('planilhasStorage — helpers de chave', () => {
  it('sanitiza o id do usuário para uso seguro no prefixo', () => {
    expect(sanitizarUsuario('abc-123_XYZ')).toBe('abc-123_XYZ');
    expect(sanitizarUsuario('a/b\\c d.é')).toBe('a_b_c_d__');
    expect(sanitizarUsuario('')).toBe('anonimo');
    expect(sanitizarUsuario(null)).toBe('anonimo');
    expect(sanitizarUsuario('x'.repeat(100)).length).toBe(64);
  });

  it('aceita apenas chaves no formato planilhas/<usuário>/<arquivo>', () => {
    expect(validarKey('planilhas/user1/123-arquivo.xlsx')).toBe(true);
    expect(validarKey('planilhas/user1/sub/arquivo.xlsx')).toBe(false);
    expect(validarKey('outros/user1/arquivo.xlsx')).toBe(false);
    expect(validarKey('planilhas/user1/../segredo.xlsx')).toBe(false);
    expect(validarKey('planilhas/usuário/arquivo.xlsx')).toBe(false);
    expect(validarKey('')).toBe(false);
  });
});
