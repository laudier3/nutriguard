import type { SheetContent, CellValue } from '@/lib/sheet-types';

// ===================================================================
// Helpers puros de planilha — sem React/JSX, testáveis no vitest (node).
// Usados pelo editor autenticado e pela página pública (link).
// ===================================================================

export function formatCellValue(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'number') {
    return value.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  }
  return String(value);
}

/**
 * Aplica uma alteração de célula em uma cópia imutável do conteúdo.
 * Células calculadas são sobrescritas pela reavaliação do servidor.
 */
export function applyAddress(
  content: SheetContent,
  address: string,
  value: unknown,
): SheetContent {
  const parts = address.split(':');
  const next: SheetContent = {
    fields: { ...content.fields },
    tables: Object.fromEntries(
      Object.entries(content.tables).map(([k, v]) => [k, { rows: v.rows.map((r) => ({ ...r })) }]),
    ),
  };
  if (parts.length === 2 && parts[0] === 'field') {
    next.fields[parts[1]] = value as CellValue;
  } else if (parts.length === 4 && parts[0] === 'cell') {
    const table = next.tables[parts[1]];
    if (table) table.rows[Number(parts[2])][parts[3]] = value as CellValue;
  }
  return next;
}
