import { describe, it, expect } from 'vitest';
import { formatCellValue, applyAddress } from '@/lib/sheet-utils';

// ===================================================================
// Helpers de edição de planilha (usados no editor e na página pública)
// ===================================================================

describe('formatCellValue', () => {
  it('célula vazia vira string vazia', () => {
    expect(formatCellValue(null)).toBe('');
  });

  it('booleano vira Sim/Não', () => {
    expect(formatCellValue(true)).toBe('Sim');
    expect(formatCellValue(false)).toBe('Não');
  });

  it('número usa separador brasileiro com até 3 casas', () => {
    expect(formatCellValue(1234.5)).toBe('1.234,5');
    expect(formatCellValue(0.458)).toBe('0,458');
    expect(formatCellValue(6.25)).toBe('6,25');
  });

  it('texto passa como está', () => {
    expect(formatCellValue('Geladeira')).toBe('Geladeira');
    expect(formatCellValue('C')).toBe('C');
  });
});

describe('applyAddress', () => {
  const content = {
    fields: { equipamento: 'Forno' },
    tables: {
      leituras_tab: { rows: [{ temperatura: 12, status: 'C' }] },
    },
  };

  it('aplica endereço de campo (field:<chave>)', () => {
    const next = applyAddress(content as never, 'field:equipamento', 'Geladeira');
    expect(next.fields.equipamento).toBe('Geladeira');
    expect(next.tables.leituras_tab.rows[0].temperatura).toBe(12);
  });

  it('aplica endereço de célula (cell:<tabela>:<linha>:<coluna>)', () => {
    const next = applyAddress(content as never, 'cell:leituras_tab:0:temperatura', 8);
    expect(next.tables.leituras_tab.rows[0].temperatura).toBe(8);
    expect(next.fields.equipamento).toBe('Forno');
  });

  it('não muta o conteúdo original (imutabilidade)', () => {
    const snapshot = JSON.stringify(content);
    applyAddress(content as never, 'field:equipamento', 'Outro');
    expect(JSON.stringify(content)).toBe(snapshot);
  });

  it('ignora endereço inválido sem quebrar', () => {
    const next = applyAddress(content as never, 'tabela:leituras_tab', 1);
    expect(next).toEqual(content);
  });
});
