import type { SheetTemplate, SheetCategoryId } from '../sheets.types';
import { temperaturaTemplates } from './temperaturas';
import { recebimentoTemplates } from './recebimento';
import { higienizacaoTemplates } from './higienizacao';
import { operacionalTemplates } from './operacional';
import { equipeTemplates } from './equipe';

// ===================================================================
// Catálogo de modelos de planilhas
// ===================================================================

export const SHEET_TEMPLATES: SheetTemplate[] = [
  ...temperaturaTemplates,
  ...recebimentoTemplates,
  ...higienizacaoTemplates,
  ...operacionalTemplates,
  ...equipeTemplates,
];

const byId = new Map(SHEET_TEMPLATES.map((t) => [t.id, t]));

export function getTemplate(id: string): SheetTemplate | undefined {
  return byId.get(id);
}

export function getTemplatesByCategory(category: SheetCategoryId): SheetTemplate[] {
  return SHEET_TEMPLATES.filter((t) => t.category === category);
}

/** Retorna todas as chaves de campo/tabela/coluna de um modelo. */
export function listTemplateKeys(template: SheetTemplate): {
  fields: Set<string>;
  tables: Set<string>;
  columns: Map<string, Set<string>>;
} {
  const fields = new Set<string>();
  const tables = new Set<string>();
  const columns = new Map<string, Set<string>>();

  for (const section of template.sections) {
    for (const field of section.fields ?? []) {
      if (fields.has(field.key)) {
        throw new Error(`Chave de campo duplicada no template "${template.id}": ${field.key}`);
      }
      fields.add(field.key);
    }
    for (const table of section.tables ?? []) {
      if (tables.has(table.key)) {
        throw new Error(`Chave de tabela duplicada no template "${template.id}": ${table.key}`);
      }
      tables.add(table.key);
      const cols = new Set<string>();
      for (const col of table.columns) {
        if (cols.has(col.key)) {
          throw new Error(`Coluna duplicada na tabela "${table.key}" do template "${template.id}": ${col.key}`);
        }
        cols.add(col.key);
      }
      columns.set(table.key, cols);
    }
  }

  return { fields, tables, columns };
}
