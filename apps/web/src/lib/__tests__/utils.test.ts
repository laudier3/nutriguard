import { describe, it, expect } from 'vitest';
import {
  cn,
  formatCurrency,
  formatDate,
  formatPhone,
  formatCnpj,
  formatCnpjInput,
  validateCnpj,
  formatCpf,
  formatCpfInput,
  validateCpf,
  getInitials,
  slugify,
} from '../utils';

// Intl pt-BR usa espaço não separável (U+00A0) — normaliza para comparação
const normalize = (s: string) => s.replace(/\s/g, ' ');

describe('cn', () => {
  it('junta classes e ignora valores falsy', () => {
    expect(cn('a', false, 'b', undefined, null)).toBe('a b');
  });

  it('resolve conflitos tailwind (última classe vence)', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });
});

describe('formatCurrency', () => {
  it('formata em BRL', () => {
    expect(normalize(formatCurrency(1234.5))).toBe('R$ 1.234,50');
  });

  it('formata zero', () => {
    expect(normalize(formatCurrency(0))).toBe('R$ 0,00');
  });
});

describe('formatDate', () => {
  it('formata no padrão brasileiro dd/mm/aaaa', () => {
    expect(formatDate(new Date(2026, 7, 30))).toBe('30/08/2026');
    expect(formatDate(new Date(2026, 0, 5))).toBe('05/01/2026');
  });
});

describe('formatPhone', () => {
  it('formata celular (11 dígitos)', () => {
    expect(formatPhone('11999998888')).toBe('(11) 99999-8888');
  });

  it('formata fixo (10 dígitos)', () => {
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
  });

  it('retorna o valor original quando não reconhece', () => {
    expect(formatPhone('123')).toBe('123');
  });
});

describe('CNPJ', () => {
  it('formatCnpj aplica a máscara', () => {
    expect(formatCnpj('11222333000181')).toBe('11.222.333/0001-81');
  });

  it('formatCnpjInput aplica a máscara progressivamente', () => {
    expect(formatCnpjInput('1122')).toBe('11.22');
    expect(formatCnpjInput('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatCnpjInput('112223330001819999')).toBe('11.222.333/0001-81');
  });

  it('validateCnpj aceita um CNPJ válido (com máscara ou não)', () => {
    expect(validateCnpj('11.222.333/0001-81')).toBe(true);
    expect(validateCnpj('11222333000181')).toBe(true);
  });

  it('validateCnpj rejeita dígitos repetidos, tamanho errado e dígito trocado', () => {
    expect(validateCnpj('11111111111111')).toBe(false);
    expect(validateCnpj('123')).toBe(false);
    expect(validateCnpj('11222333000182')).toBe(false);
  });
});

describe('CPF', () => {
  it('formatCpf aplica a máscara', () => {
    expect(formatCpf('52998224725')).toBe('529.982.247-25');
  });

  it('formatCpfInput aplica a máscara progressivamente', () => {
    expect(formatCpfInput('52998')).toBe('529.98');
    expect(formatCpfInput('52998224725')).toBe('529.982.247-25');
    expect(formatCpfInput('529982247259999')).toBe('529.982.247-25');
  });

  it('validateCpf aceita um CPF válido (com máscara ou não)', () => {
    expect(validateCpf('529.982.247-25')).toBe(true);
    expect(validateCpf('52998224725')).toBe(true);
  });

  it('validateCpf rejeita dígitos repetidos, tamanho errado e dígito trocado', () => {
    expect(validateCpf('11111111111')).toBe(false);
    expect(validateCpf('123')).toBe(false);
    expect(validateCpf('52998224726')).toBe(false);
  });
});

describe('getInitials', () => {
  it('pega as iniciais das duas primeiras palavras', () => {
    expect(getInitials('Ana Maria Silva')).toBe('AM');
  });

  it('nome com uma palavra retorna a inicial', () => {
    expect(getInitials('João')).toBe('J');
  });

  it('nome vazio retorna string vazia', () => {
    expect(getInitials('')).toBe('');
    expect(getInitials('   ')).toBe('');
  });
});

describe('slugify', () => {
  it('converte para slug sem acentos e sem espaços', () => {
    expect(slugify('Pão & Cia!!')).toBe('pao-cia');
  });

  it('remove hífens das pontas', () => {
    expect(slugify('  Padaria Central  ')).toBe('padaria-central');
  });
});
