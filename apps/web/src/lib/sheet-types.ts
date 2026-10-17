// ===================================================================
// Tipos do módulo de Planilhas Inteligentes (espelham a API NestJS).
// ===================================================================

export type SheetCategoryId =
  | 'temperaturas'
  | 'recebimento'
  | 'higienizacao'
  | 'operacional'
  | 'equipe';

export type SheetStatus = 'OPEN' | 'CLOSED' | 'ARCHIVED';

export type CellValue = string | number | boolean | null;

export interface SheetCategory {
  id: SheetCategoryId;
  label: string;
  description?: string;
}

export interface SheetLegalRef {
  norm: string;
  article?: string;
  note?: string;
}

export interface SheetParam {
  key: string;
  label: string;
  value: number;
  unit?: string;
  source: string;
  article?: string;
  scopeNote?: string;
}

export interface SheetFieldDef {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  readonly?: boolean;
  options?: string[];
  placeholder?: string;
  width?: number;
  unit?: string;
  min?: number;
  max?: number;
  defaultValue?: CellValue;
  /** Preenchimento automático (espelho do tipo do backend — só tipagem). */
  autofill?: 'date' | 'dateEnd' | 'responsible' | { type: 'limit'; from: string };
  formula?: SheetFormula;
}

export interface SheetColumnDef extends SheetFieldDef {
  colWidth?: number;
}

export interface SheetFormula {
  op: string;
  a?: string;
  b?: string;
  part?: string;
  total?: string;
  table?: string;
  column?: string;
  match?: string;
  cells?: string[];
  factorA?: number;
  decimals?: number;
}

export interface SheetTableDef {
  key: string;
  title: string;
  addRows?: boolean;
  minRows?: number;
  initialRows?: number;
  /** Valores pré-definidos das linhas iniciais (lista de alimentos/equipamentos). */
  initialRowValues?: Record<string, CellValue>[];
  rowLabelPrefix?: string;
  expiry?: { column: string; days: number; label?: string };
  overdue?: { column: string; doneColumn?: string; doneValues?: string[]; label?: string };
  qualityCheck?: { columns: string[]; badValues: string[]; message: string };
  columns: SheetColumnDef[];
}

export interface SheetSectionDef {
  key: string;
  title: string;
  fields?: SheetFieldDef[];
  tables?: SheetTableDef[];
}

export interface SheetTemplate {
  id: string;
  name: string;
  description: string;
  category: SheetCategoryId;
  version: number;
  updatedAt: string;
  periods: string[];
  unitRequired: boolean;
  responsibleRequired: boolean;
  legalRefs: SheetLegalRef[];
  instructions: string[];
  params?: SheetParam[];
  signature?: { fill: boolean; verify: boolean };
  pageOrientation?: 'portrait' | 'landscape';
  sections: SheetSectionDef[];
}

export interface SheetAlert {
  level: 'info' | 'warning' | 'error';
  message: string;
  cell?: string;
  reference?: string;
}

export interface SheetMeta {
  progressPercent: number;
  filledRequired: number;
  totalRequired: number;
  conformityPercent: number | null;
  conformityChecked: number;
  nonConformityCount: number;
  alerts: SheetAlert[];
  evaluatedAt: string;
}

export interface SheetRow {
  [key: string]: CellValue;
}

export interface SheetContent {
  fields: Record<string, CellValue>;
  tables: Record<string, { rows: SheetRow[] }>;
}

export interface SheetSummary {
  total: number;
  open: number;
  closed: number;
  pending: number;
  filled: number;
  nonConformities: number;
  withAlerts: number;
}

export interface SheetListItem {
  id: string;
  name: string;
  templateId: string;
  templateVersion: number;
  category: SheetCategoryId;
  status: SheetStatus;
  version: number;
  /** Documento demonstrativo: medições são SIMULAÇÃO, nunca registro real. */
  demo: boolean;
  referenceDate: string;
  referenceEndAt: string | null;
  period: string | null;
  unitName: string | null;
  responsibleName: string | null;
  verifiedByName: string | null;
  meta: SheetMeta;
  createdAt: string;
  updatedAt: string;
}

export interface SheetDetail extends SheetListItem {
  template: SheetTemplate;
  content: SheetContent;
}

/** Resultado da verificação pré-exportação (estrutura + pendências). */
export interface SheetVerifyResult {
  id: string;
  ok: boolean;
  tables: { key: string; title: string; expected: number; actual: number; ok: boolean }[];
  pendingCount: number;
  pending: { address: string; label: string; reason: string }[];
  progressPercent: number;
}

export interface SheetsResponse {
  data: SheetListItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    summary: SheetSummary;
  };
}

export interface SheetShare {
  id: string;
  role: 'VIEW' | 'EDIT';
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  active: boolean;
  token?: string;
  url?: string;
}

export interface SheetVersionInfo {
  version: number;
  changes: string | null;
  createdAt: string;
  createdById: string | null;
  meta: SheetMeta;
}

// ─────────────────────────────────────────────────────────────────────
// Categorias (espelha o backend)
// ─────────────────────────────────────────────────────────────────────

export const SHEET_CATEGORIES: SheetCategory[] = [
  { id: 'temperaturas', label: 'Temperaturas' },
  { id: 'recebimento', label: 'Recebimento e Fornecedores' },
  { id: 'higienizacao', label: 'Higienização e Boas Práticas' },
  { id: 'operacional', label: 'Gestão Operacional e Custos' },
  { id: 'equipe', label: 'Equipe e Conformidade' },
];

export function categoryLabel(id: string): string {
  return SHEET_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export const SHEET_STATUS_LABELS: Record<SheetStatus, string> = {
  OPEN: 'Aberta',
  CLOSED: 'Encerrada',
  ARCHIVED: 'Arquivada',
};

export const SHEET_PERIOD_LABELS: Record<string, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
  custom: 'Período personalizado',
};
