'use client';

import { Plus, Trash2, Lock, Copy } from 'lucide-react';
import type {
  SheetTemplate, SheetContent, SheetFieldDef, SheetColumnDef, CellValue, SheetTableDef,
} from '@/lib/sheet-types';
import { formatCellValue } from '@/lib/sheet-utils';

// Re-export do helper imutável para as páginas (editor e link público).
export { applyAddress } from '@/lib/sheet-utils';

// ===================================================================
// Renderização de planilha: seções com campos e tabelas.
// Usado pelo editor autenticado e pela página pública (link).
// Células calculadas/protegidas nunca recebem input.
// ===================================================================

const inputBaseClass =
  'w-full min-w-0 rounded-md border border-border bg-background px-2 py-1.5 text-sm ' +
  'focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/60 ' +
  'disabled:opacity-60 disabled:cursor-not-allowed';

interface SheetViewerProps {
  template: SheetTemplate;
  content: SheetContent;
  editable: boolean;
  onChange?: (address: string, value: unknown) => void;
  onAddRow?: (tableKey: string) => void;
  onRemoveRow?: (tableKey: string, rowIndex: number) => void;
  onFillDown?: (tableKey: string) => void;
}

export function SheetViewer({
  template, content, editable, onChange, onAddRow, onRemoveRow, onFillDown,
}: SheetViewerProps) {
  return (
    <div className="space-y-8">
      {template.sections.map((section) => (
        <section key={section.key} className="space-y-4">
          <h3 className="text-lg font-semibold text-foreground border-b border-border pb-2">
            {section.title}
          </h3>

          {!!section.fields?.length && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {section.fields.map((field) => (
                <FieldCell
                  key={field.key}
                  def={field}
                  value={content.fields[field.key] ?? null}
                  editable={editable}
                  address={`field:${field.key}`}
                  onChange={onChange}
                />
              ))}
            </div>
          )}

          {section.tables?.map((table) => (
            <TableBlock
              key={table.key}
              table={table}
              rows={content.tables[table.key]?.rows ?? []}
              editable={editable}
              onChange={onChange}
              onAddRow={onAddRow}
              onRemoveRow={onRemoveRow}
              onFillDown={onFillDown}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Campo de seção
// ─────────────────────────────────────────────────────────────────────

function FieldCell({
  def, value, editable, address, onChange,
}: {
  def: SheetFieldDef;
  value: CellValue;
  editable: boolean;
  address: string;
  onChange?: (address: string, value: unknown) => void;
}) {
  const isLocked = !!def.readonly || def.type === 'calculated';

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
        {def.label}
        {def.required && <span className="text-destructive">*</span>}
        {isLocked && <Lock className="h-3 w-3 text-muted-foreground/60" />}
        {def.unit && <span className="font-normal text-muted-foreground/70">({def.unit})</span>}
      </label>
      {isLocked ? (
        <div className={`${inputBaseClass} bg-muted/50 font-medium`}>
          {formatCellValue(value) || '—'}
        </div>
      ) : editable ? (
        <CellInput
          def={def}
          value={value}
          onChange={(v) => onChange?.(address, v)}
          pending={
            def.required && (value === null || value === undefined || value === '')
              ? 'Pendente — preencher este campo.'
              : undefined
          }
        />
      ) : (
        <div className={`${inputBaseClass} bg-muted/30`}>{formatCellValue(value) || '—'}</div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Tabela
// ─────────────────────────────────────────────────────────────────────

function TableBlock({
  table, rows, editable, onChange, onAddRow, onRemoveRow, onFillDown,
}: {
  table: SheetTableDef;
  rows: Record<string, CellValue>[];
  editable: boolean;
  onChange?: (address: string, value: unknown) => void;
  onAddRow?: (tableKey: string) => void;
  onRemoveRow?: (tableKey: string, rowIndex: number) => void;
  onFillDown?: (tableKey: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-foreground/90">{table.title}</h4>
        {editable && table.addRows && (
          <div className="flex items-center gap-2">
            {onFillDown && rows.length >= 2 && (
              <button
                type="button"
                onClick={() => onFillDown(table.key)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                title="Copia os valores da linha anterior para as células vazias das linhas seguintes"
              >
                <Copy className="h-3.5 w-3.5" /> Copiar linha anterior
              </button>
            )}
            {onAddRow && (
              <button
                type="button"
                onClick={() => onAddRow(table.key)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar linha
              </button>
            )}
          </div>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-muted/60">
              <th className="px-2 py-2 text-left text-xs font-semibold text-muted-foreground w-8">#</th>
              {table.columns.map((col) => (
                <th
                  key={col.key}
                  className="px-2 py-2 text-left text-xs font-semibold text-muted-foreground"
                  style={{ minWidth: (col.colWidth ?? 14) * 8 }}
                >
                  {col.label}
                  {col.required && <span className="text-destructive">*</span>}
                  {col.unit && <span className="font-normal text-muted-foreground/70"> ({col.unit})</span>}
                </th>
              ))}
              {editable && table.addRows && onRemoveRow && <th className="w-8" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-t border-border hover:bg-muted/30 transition-colors">
                <td className="px-2 py-1 text-xs text-muted-foreground">{r + 1}</td>
                {table.columns.map((col) => {
                  const isLocked = !!col.readonly || col.type === 'calculated';
                  const value = row[col.key] ?? null;
                  return (
                    <td key={col.key} className="px-1.5 py-1 align-middle">
                      {isLocked ? (
                        <div className="rounded-md bg-muted/50 px-2 py-1.5 text-sm font-medium text-foreground/80">
                          {formatCellValue(value) || '—'}
                        </div>
                      ) : editable ? (
                        <CellInput
                          def={col}
                          value={value}
                          onChange={(v) => onChange?.(`cell:${table.key}:${r}:${col.key}`, v)}
                          pending={
                            col.required && (value === null || value === undefined || value === '')
                              ? 'Pendente — preencher esta célula.'
                              : undefined
                          }
                        />
                      ) : (
                        <div className="rounded-md bg-muted/30 px-2 py-1.5 text-sm">
                          {formatCellValue(value) || '—'}
                        </div>
                      )}
                    </td>
                  );
                })}
                {editable && table.addRows && onRemoveRow && (
                  <td className="px-1.5 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveRow(table.key, r)}
                      className="rounded-md p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      title="Remover linha"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr className="border-t border-border">
                <td colSpan={table.columns.length + 2} className="px-3 py-4 text-center text-sm text-muted-foreground">
                  Nenhuma linha. {editable && table.addRows ? 'Use "Adicionar linha".' : ''}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Input por tipo de célula
// ─────────────────────────────────────────────────────────────────────

function CellInput({
  def, value, onChange, pending,
}: {
  def: SheetFieldDef | SheetColumnDef;
  value: CellValue;
  onChange: (value: unknown) => void;
  /** Motivo da pendência (célula obrigatória vazia) — marcação visual. */
  pending?: string;
}) {
  const empty = value === null || value === undefined ? '' : value;
  const type = def.type;
  const pendingClass = pending
    ? ' border-dashed border-amber-500/70 bg-amber-500/[0.05] focus:border-amber-500'
    : '';
  const pendingProps = pending ? { title: pending } : {};

  if (type === 'select') {
    return (
      <select
        className={`${inputBaseClass}${pendingClass}`}
        value={String(empty)}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        {...pendingProps}
      >
        <option value="">—</option>
        {(def.options ?? []).map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    );
  }

  if (type === 'check') {
    return (
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-border accent-primary"
        checked={value === true}
        onChange={(e) => onChange(e.target.checked)}
        {...pendingProps}
      />
    );
  }

  if (type === 'date') {
    return (
      <input
        type="date"
        className={`${inputBaseClass}${pendingClass}`}
        value={String(empty)}
        onChange={(e) => onChange(e.target.value || null)}
        {...pendingProps}
      />
    );
  }

  if (type === 'time') {
    return (
      <input
        type="time"
        className={`${inputBaseClass}${pendingClass}`}
        value={String(empty)}
        onChange={(e) => onChange(e.target.value || null)}
        {...pendingProps}
      />
    );
  }

  if (type === 'number' || type === 'integer') {
    return (
      <input
        type="number"
        step={type === 'integer' ? 1 : 'any'}
        min={def.min}
        max={def.max}
        className={`${inputBaseClass}${pendingClass}`}
        value={empty === '' ? '' : String(empty)}
        placeholder={def.placeholder}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        {...pendingProps}
      />
    );
  }

  // text, signature, área de texto
  return (
    <input
      type="text"
      className={`${inputBaseClass}${pendingClass}`}
      value={String(empty)}
      placeholder={def.placeholder}
      maxLength={1000}
      onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
      {...pendingProps}
    />
  );
}

/**
 * Mutação otimista: o servidor reavalia e devolve o conteúdo definitivo.
 * applyAddress vive em @/lib/sheet-utils (puro, testável no vitest).
 */

