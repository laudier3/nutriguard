import { generateSlug } from './slug.util';

describe('generateSlug', () => {
  it('converte para minúsculas', () => {
    const slug = generateSlug('NutriGuards Cozinha');
    expect(slug.startsWith('nutriguards-cozinha-')).toBe(true);
  });

  it('remove acentos e caracteres especiais', () => {
    const slug = generateSlug('Açúcar & Cia');
    expect(slug.startsWith('acucar-cia-')).toBe(true);
  });

  it('substitui não-alfanuméricos por hífen e remove hífens das pontas', () => {
    const slug = generateSlug('  Pão & Cia!!  ');
    expect(slug.startsWith('pao-cia-')).toBe(true);
  });

  it('termina com sufixo hex de 8 caracteres', () => {
    expect(generateSlug('Empresa Teste')).toMatch(/-[a-f0-9]{8}$/);
  });

  it('gera slugs diferentes para o mesmo nome (sufixo aleatório evita colisão)', () => {
    expect(generateSlug('Padaria Central')).not.toBe(generateSlug('Padaria Central'));
  });

  it('nome vazio gera apenas o sufixo aleatório', () => {
    expect(generateSlug('')).toMatch(/^-[a-f0-9]{8}$/);
  });
});
