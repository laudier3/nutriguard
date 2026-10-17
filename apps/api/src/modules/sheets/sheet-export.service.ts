import { Injectable } from '@nestjs/common';
import {
  SheetTemplate, SheetContent, SheetTable, CellValue,
} from './sheets.types';
import { toNumber } from './sheet-engine';

// ===================================================================
// Exportação de planilhas: XLSX (exceljs), PDF (jspdf/autotable) e CSV.
//
// Segurança:
//  - Injeção de fórmula (CSV/Excel): valores que iniciam com = + - @
//    são prefixados com apóstrofo.
//  - Nunca exportar dados de outras empresas: os dados vêm da planilha
//    já validada pelo escopo da empresa.
// ===================================================================

let jsPDFModule: any;
let autoTableModule: any;

async function ensureJsPDF() {
  if (!jsPDFModule) {
    const mod = await import('jspdf');
    jsPDFModule = mod.jsPDF || mod.default;
  }
  if (!autoTableModule) {
    const tbl = await import('jspdf-autotable');
    autoTableModule = tbl.default || tbl;
  }
  return { jsPDF: jsPDFModule, autoTable: autoTableModule };
}

const FORMULA_INJECTION = /^[=+\-@\t\r]/;

/** Protege valores contra injeção de fórmula em CSV/Excel. */
export function escapeFormula(value: CellValue): CellValue {
  if (typeof value !== 'string') return value;
  if (FORMULA_INJECTION.test(value)) {
    return `'${value}`;
  }
  return value;
}

function formatCell(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return String(value);
}

/** Texto seguro para células de planilha (escape de injeção de fórmula). */
function safeCellText(value: CellValue): string {
  return formatCell(escapeFormula(value));
}

function formatNumber(value: CellValue, decimals = 2): string {
  const n = toNumber(value);
  if (n === null) return '';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export interface SheetExportContext {
  companyName: string;
  companyDoc?: string | null;
  fantasyName?: string | null;
  companyAddress?: string | null;
  unitName?: string | null;
  responsibleName?: string | null;
  verifiedByName?: string | null;
  referenceDate: Date;
  referenceEndAt?: Date | null;
  /** Documento simulado: marcação visível em todos os formatos. */
  demo?: boolean;
  /** Logotipo da empresa para o cabeçalho (PNG/JPEG). */
  logo?: { data: Buffer; mimeType: string } | null;
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export function toCsv(template: SheetTemplate, content: SheetContent, context: SheetExportContext): string {
  const lines: string[] = [];

  const pushRow = (values: string[]) => {
    lines.push(
      values
        .map((v) => {
          const escaped = escapeFormula(v);
          const str = formatCell(escaped);
          return /[;"\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(';'),
    );
  };

  // Cabeçalho de identificação
  if (context.demo) {
    pushRow(['SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL']);
  }
  pushRow(['EMPRESA', context.companyName]);
  pushRow(['CNPJ/CPF', context.companyDoc ?? '']);
  if (context.fantasyName) pushRow(['NOME FANTASIA', context.fantasyName]);
  if (context.companyAddress) pushRow(['ENDEREÇO', context.companyAddress]);
  pushRow(['UNIDADE', context.unitName ?? '']);
  pushRow(['PERÍODO', formatPeriod(context)]);
  pushRow(['RESPONSÁVEL', context.responsibleName ?? '']);
  pushRow(['MODELO', `${template.name} (v${template.version})`]);
  pushRow([]);

  for (const section of template.sections) {
    if (section.fields?.length) {
      pushRow([section.title.toUpperCase()]);
      for (const field of section.fields) {
        pushRow([field.label, formatCell(content.fields[field.key] ?? '')]);
      }
      pushRow([]);
    }
    if (section.tables?.length) {
      for (const table of section.tables) {
        pushRow([table.title.toUpperCase()]);
        pushRow(table.columns.map((c) => c.label));
        const data = content.tables[table.key];
        for (const row of data?.rows ?? []) {
          pushRow(table.columns.map((c) => formatCell(row[c.key] ?? '')));
        }
        pushRow([]);
      }
    }
  }

  // BOM UTF-8 + CRLF (compatível com Excel no Brasil)
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function formatDatePtBr(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

function formatPeriod(context: SheetExportContext): string {
  const start = formatDatePtBr(context.referenceDate);
  if (context.referenceEndAt) {
    return `${start} a ${formatDatePtBr(context.referenceEndAt)}`;
  }
  return start;
}

// ---------------------------------------------------------------------------
// XLSX
// ---------------------------------------------------------------------------

const COLUMN_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function columnLetter(index: number): string {
  if (index < 26) return COLUMN_LETTERS[index];
  return COLUMN_LETTERS[Math.floor(index / 26) - 1] + COLUMN_LETTERS[index % 26];
}

/**
 * Traduz fórmulas de escopo de linha (div/mult/add/sub/percent) para
 * fórmulas nativas do Excel. Retorna null quando não for seguro traduzir.
 */
function excelRowFormula(formula: any, colIndexByKey: Map<string, number>, headerRow: number): string | null {
  const row = headerRow + 1; // primeira linha de dados
  const ref = (key?: string) => {
    if (!key) return null;
    const idx = colIndexByKey.get(key);
    if (idx === undefined) return null;
    return `${columnLetter(idx)}${row}`;
  };
  const guard = (r: string) => `IF(OR(${r}="",NOT(ISNUMBER(${r}))),"",`;

  switch (formula.op) {
    case 'div': {
      const a = ref(formula.a);
      const b = ref(formula.b);
      if (!a || !b) return null;
      const factor = formula.factorA && formula.factorA !== 1 ? `${formula.factorA}*` : '';
      return `${guard(a)}IF(${b}=0,"",ROUND(${factor}${a}/${b},${formula.decimals ?? 2})))`;
    }
    case 'mult': {
      const a = ref(formula.a);
      const b = ref(formula.b);
      if (!a || !b) return null;
      const factor = formula.factorA && formula.factorA !== 1 ? `${formula.factorA}*` : '';
      return `${guard(a)}ROUND(${factor}${a}*${b},${formula.decimals ?? 2}))`;
    }
    case 'add': {
      const a = ref(formula.a);
      const b = ref(formula.b);
      if (!a || !b) return null;
      return `${guard(a)}ROUND(${a}+${b},${formula.decimals ?? 2}))`;
    }
    case 'sub': {
      const a = ref(formula.a);
      const b = ref(formula.b);
      if (!a || !b) return null;
      return `${guard(a)}ROUND(${a}-${b},${formula.decimals ?? 2}))`;
    }
    case 'percent': {
      const part = ref(formula.part);
      const total = ref(formula.total);
      if (!part || !total) return null;
      return `${guard(part)}IF(${total}=0,"",ROUND(100*${part}/${total},${formula.decimals ?? 1})))`;
    }
    default:
      return null;
  }
}

export async function toXlsx(
  template: SheetTemplate,
  content: SheetContent,
  context: SheetExportContext,
): Promise<Buffer> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NutriGuards';
  workbook.created = new Date();

  const headerFill = {
    type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E6F50' },
  };
  const headerFont = { bold: true, color: { argb: 'FFFFFFFF' } };
  const thinBorder: any = {
    top: { style: 'thin' }, left: { style: 'thin' },
    bottom: { style: 'thin' }, right: { style: 'thin' },
  };

  const styleHeader = (row: any) => {
    row.eachCell((cell: any) => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.border = thinBorder;
    });
    row.height = 22;
  };

  // ── Aba de identificação ─────────────────────────────────────────
  const info = workbook.addWorksheet('Identificação', { views: [{ showGridLines: false }] });
  info.columns = [{ width: 30 }, { width: 60 }];
  if (context.demo) {
    const banner = info.addRow(['SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL']);
    banner.getCell(1).font = { bold: true, color: { argb: 'FFC62828' }, size: 12 };
    info.mergeCells(1, 1, 1, 2);
    info.getRow(1).height = 22;
    info.addRow([]);
  }
  const infoRows: [string, string][] = [
    ['Empresa', context.companyName],
    ['CNPJ/CPF', context.companyDoc ?? ''],
    ...(context.fantasyName ? [['Nome fantasia', context.fantasyName] as [string, string]] : []),
    ...(context.companyAddress ? [['Endereço', context.companyAddress] as [string, string]] : []),
    ['Unidade', context.unitName ?? ''],
    ['Período de referência', formatPeriod(context)],
    ['Responsável pelo preenchimento', context.responsibleName ?? ''],
    ['Responsável pela verificação', context.verifiedByName ?? ''],
    ['Modelo', template.name],
    ['Versão do modelo', String(template.version)],
  ];
  for (const [label, value] of infoRows) {
    const row = info.addRow([label, value]);
    row.getCell(1).font = { bold: true };
  }
  if (context.logo) {
    try {
      const extension = context.logo.mimeType === 'image/jpeg' ? 'jpeg' : 'png';
      const logoImage = workbook.addImage({
        base64: context.logo.data.toString('base64'),
        extension,
      });
      // Logotipo ao lado da identificação (coluna C), sem sobrepor texto.
      info.addImage(logoImage, {
        tl: { col: 2.4, row: 0.2 },
        ext: { width: 110, height: 110 },
      });
    } catch (error) {
      // Logotipo inválido não impede a exportação
    }
  }
  if (template.legalRefs?.length) {
    info.addRow([]);
    info.addRow(['Referências normativas', '']).getCell(1).font = { bold: true };
    for (const ref of template.legalRefs) {
      info.addRow(['', `${ref.norm}${ref.article ? ` — ${ref.article}` : ''}${ref.note ? `: ${ref.note}` : ''}`]);
    }
  }
  if (template.instructions?.length) {
    info.addRow([]);
    info.addRow(['Instruções', '']).getCell(1).font = { bold: true };
    for (const instruction of template.instructions) {
      info.addRow(['', instruction]);
    }
  }

  // ── Abas por seção ───────────────────────────────────────────────
  let sectionIndex = 0;
  for (const section of template.sections) {
    sectionIndex++;
    const ws = workbook.addWorksheet(`${sectionIndex} - ${section.title.slice(0, 27)}`);
    let currentRow = 1;

    if (section.fields?.length) {
      for (const field of section.fields) {
        const value = content.fields[field.key];
        const cell = ws.getCell(`B${currentRow}`);
        cell.value = field.type === 'calculated' && typeof value === 'number'
          ? value
          : safeCellText(value);
        cell.border = thinBorder;
        if (field.type === 'calculated') {
          cell.numFmt = field.formula?.decimals !== undefined ? `0.${'0'.repeat(field.formula.decimals)}` : '0.00';
        }
        const labelCell = ws.getCell(`A${currentRow}`);
        labelCell.value = field.label;
        labelCell.font = { bold: true };
        labelCell.border = thinBorder;
        ws.getColumn(1).width = 34;
        ws.getColumn(2).width = 50;
        currentRow++;
      }
      currentRow++; // espaço entre blocos
    }

    if (section.tables?.length) {
      for (const table of section.tables) {
        currentRow = renderTableWorksheet(ws, table, content.tables[table.key], currentRow, styleHeader);
        currentRow += 2;
      }
    }
  }

  // Assinaturas
  const sig = workbook.addWorksheet('Assinaturas', { views: [{ showGridLines: false }] });
  sig.columns = [{ width: 40 }, { width: 40 }];
  sig.addRow(['Responsável pelo preenchimento', 'Responsável pela verificação']);
  sig.addRow([context.responsibleName ?? '_________________________', context.verifiedByName ?? '_________________________']);
  sig.addRow(['Data: ____/____/________', 'Data: ____/____/________']);
  sig.eachRow((row, i) => {
    if (i > 1) row.height = 32;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer as ArrayBuffer);
}

function renderTableWorksheet(
  ws: any,
  table: SheetTable,
  data: { rows: Record<string, CellValue>[] } | undefined,
  startRow: number,
  styleHeader: (row: any) => void,
): number {
  // Título da tabela
  ws.getCell(`A${startRow}`).value = table.title;
  ws.getCell(`A${startRow}`).font = { bold: true, size: 12 };
  startRow++;

  const headerRow = startRow;
  const colIndexByKey = new Map<string, number>();
  table.columns.forEach((col, i) => {
    colIndexByKey.set(col.key, i);
    const letter = columnLetter(i);
    ws.getCell(`${letter}${headerRow}`).value = col.label + (col.unit ? ` (${col.unit})` : '');
    if (col.colWidth) ws.getColumn(i + 1).width = col.colWidth;
  });
  styleHeader(ws.getRow(headerRow));

  const rows = data?.rows ?? [];
  rows.forEach((row, r) => {
    const excelRow = headerRow + 1 + r;
    table.columns.forEach((col, i) => {
      const letter = columnLetter(i);
      const cell = ws.getCell(`${letter}${excelRow}`);
      const raw = row[col.key] ?? null;

      if (col.type === 'calculated' && col.formula) {
        const native = excelRowFormula(col.formula, colIndexByKey, headerRow);
        if (native) {
          cell.value = { formula: native };
        } else if (typeof raw === 'number') {
          cell.value = raw;
        } else {
          cell.value = '';
        }
      } else {
        cell.value = safeCellText(raw);
      }

      cell.border = {
        top: { style: 'thin' }, left: { style: 'thin' },
        bottom: { style: 'thin' }, right: { style: 'thin' },
      };
      cell.alignment = { vertical: 'middle', wrapText: true };

      if (col.type === 'number' || col.type === 'integer' || (col.type === 'calculated' && typeof raw === 'number')) {
        cell.numFmt = col.type === 'integer' ? '0' : '0.00';
      }
    });
  });

  return headerRow + rows.length + 1;
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

export async function toPdf(
  template: SheetTemplate,
  content: SheetContent,
  context: SheetExportContext,
): Promise<Buffer> {
  const { jsPDF, autoTable } = await ensureJsPDF();
  const orientation = template.pageOrientation === 'portrait' ? 'portrait' : 'landscape';
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  let y = margin;

  // ── Cabeçalho ────────────────────────────────────────────────────
  if (context.logo) {
    try {
      doc.addImage(
        `data:${context.logo.mimeType};base64,${context.logo.data.toString('base64')}`,
        context.logo.mimeType === 'image/jpeg' ? 'JPEG' : 'PNG',
        margin, y - 2, 20, 20,
      );
    } catch {
      // Logotipo inválido não impede a exportação
    }
  }
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(context.companyName, pageWidth / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(template.name, pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFontSize(9);
  doc.text(
    `Período: ${formatPeriod(context)}   |   Unidade: ${context.unitName ?? '—'}   |   Responsável: ${context.responsibleName ?? '—'}`,
    pageWidth / 2, y, { align: 'center' },
  );
  y += 5;
  if (context.demo) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(198, 40, 40);
    doc.text('SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL', pageWidth / 2, y, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    y += 6;
  } else {
    y += 3;
  }

  // ── Parâmetros / referências ─────────────────────────────────────
  if (template.params?.length) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Parâmetros do modelo:', margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    for (const param of template.params) {
      doc.text(
        `• ${param.label}: ${param.value}${param.unit ?? ''} — ${param.source}${param.article ? ` (${param.article})` : ''}`,
        margin, y,
      );
      y += 4;
    }
    y += 3;
  }

  // ── Seções ───────────────────────────────────────────────────────
  for (const section of template.sections) {
    if (y > doc.internal.pageSize.getHeight() - 30) {
      doc.addPage();
      y = margin;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(section.title, margin, y);
    y += 5;

    if (section.fields?.length) {
      const rows = section.fields.map((field) => [
        field.label,
        formatCell(content.fields[field.key] ?? ''),
      ]);
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Campo', 'Valor']],
        body: rows,
        styles: { fontSize: 8.5, cellPadding: 1.5 },
        headStyles: { fillColor: [30, 111, 80] },
        columnStyles: { 0: { cellWidth: 70, fontStyle: 'bold' } },
      });
      y = (doc as any).lastAutoTable.finalY + 4;
    }

    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      const head = table.columns.map((c) => c.label + (c.unit ? ` (${c.unit})` : ''));
      const body = (data?.rows ?? []).map((row) =>
        table.columns.map((c) => {
          const raw = row[c.key] ?? '';
          return c.type === 'number' || c.type === 'integer'
            ? (toNumber(raw) !== null ? formatNumber(raw, 1) : '')
            : formatCell(raw);
        }),
      );
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [head],
        body,
        styles: { fontSize: 7.5, cellPadding: 1.2, overflow: 'linebreak' },
        headStyles: { fillColor: [30, 111, 80], fontSize: 7.5 },
        didDrawPage: () => { /* página pode crescer; rodapé desenhado no fim */ },
      });
      y = (doc as any).lastAutoTable.finalY + 4;
    }
  }

  // ── Assinaturas ──────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `${context.demo ? 'SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL — ' : ''}${context.companyName} — ${template.name} — página ${page} de ${totalPages}`,
      pageWidth / 2, h - 6, { align: 'center' },
    );
  }

  const lastPage = doc.getNumberOfPages();
  doc.setPage(lastPage);
  let sigY = (doc as any).lastAutoTable?.finalY ?? y;
  if (sigY > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage();
    sigY = margin + 5;
  }
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Assinaturas', margin, sigY + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Responsável pelo preenchimento: ${context.responsibleName ?? ''}`, margin, sigY + 13);
  doc.text(`Data: ____/____/________`, margin, sigY + 19);
  doc.text(`Responsável pela verificação: ${context.verifiedByName ?? ''}`, margin + 140, sigY + 13);
  doc.text(`Data: ____/____/________`, margin + 140, sigY + 19);

  const out = doc.output('arraybuffer');
  return Buffer.from(out as ArrayBuffer);
}

// ---------------------------------------------------------------------------
// Serviço injetável (delega para as funções puras acima, testáveis isoladamente)
// ---------------------------------------------------------------------------

@Injectable()
export class SheetExportService {
  toCsv(template: SheetTemplate, content: SheetContent, context: SheetExportContext): string {
    return toCsv(template, content, context);
  }

  toXlsx(template: SheetTemplate, content: SheetContent, context: SheetExportContext): Promise<Buffer> {
    return toXlsx(template, content, context);
  }

  toPdf(template: SheetTemplate, content: SheetContent, context: SheetExportContext): Promise<Buffer> {
    return toPdf(template, content, context);
  }
}
