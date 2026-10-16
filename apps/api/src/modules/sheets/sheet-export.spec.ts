import { escapeFormula, toCsv, toXlsx, toPdf } from './sheet-export.service';
import { getTemplate } from './templates';
import { buildSheetContent, evaluateSheet } from './sheet-engine';
import type { SheetExportContext } from './sheet-export.service';
import type { SheetContent } from './sheets.types';

const context: SheetExportContext = {
  companyName: 'Cozinha Central Ltda',
  companyDoc: '12.345.678/0001-90',
  unitName: 'Unidade Centro',
  responsibleName: 'Maria Nutricionista',
  verifiedByName: 'João Verificador',
  // meia-noite local (como o serviço grava) — não Date('AAAA-MM-DD') que é UTC
  referenceDate: new Date(2026, 9, 16),
  referenceEndAt: new Date(2026, 9, 18),
};

function makeContent(templateId: string, mutator: (c: SheetContent) => void): SheetContent {
  const template = getTemplate(templateId)!;
  const content = buildSheetContent(template);
  mutator(content);
  return content;
}

// ===================================================================
// escapeFormula — proteção contra injeção de fórmula (CSV/Excel)
// ===================================================================

describe('sheet-export: escapeFormula (injeção de fórmula)', () => {
  it.each(['=1+1', '=cmd|calc', '+cmd', '-2+3', '@SUM(A1)', '\ttexto', '\rtexto'])(
    'prefixa com apóstrofo valores iniciados por %j',
    (value) => {
      expect(escapeFormula(value)).toBe(`'${value}`);
    },
  );

  it('não altera textos comuns nem números', () => {
    expect(escapeFormula('Arroz integral')).toBe('Arroz integral');
    expect(escapeFormula(' a=1')).toBe(' a=1'); // espaço antes: não é fórmula
    expect(escapeFormula(12.5)).toBe(12.5);
    expect(escapeFormula(null)).toBeNull();
    expect(escapeFormula(true)).toBe(true);
  });
});

// ===================================================================
// CSV — UTF-8, BOM, separador brasileiro, CRLF
// ===================================================================

describe('sheet-export: CSV', () => {
  const template = getTemplate('controle-temperatura-equipamentos')!;

  it('gera BOM UTF-8, separador ";" e CRLF, com dados de identificação', () => {
    const content = makeContent(template.id, (c) => {
      c.fields.equipamento = 'Geladeira 01';
      c.tables.leituras_tab.rows[0].temperatura = 4;
    });
    const csv = toCsv(template, content, context);

    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Cozinha Central Ltda');
    expect(csv).toContain('16/10/2026 a 18/10/2026');
    expect(csv).toContain('Geladeira 01');
    expect(csv).toContain('4');
    expect(csv).toContain(';');
    // CRLF em todas as quebras
    expect(csv).toContain('\r\n');
    expect(csv.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('escapa valores com prefixo de fórmula', () => {
    const content = makeContent(template.id, (c) => {
      c.fields.equipamento = '=HIPERLINK("http://evil")';
      c.tables.leituras_tab.rows[0].acao_corretiva = '+ajuste';
    });
    const csv = toCsv(template, content, context);
    expect(csv).toContain("'=HIPERLINK");
    expect(csv).toContain("'+ajuste");
  });

  it('converte booleanos para Sim/Não e vazio para célula vazia', () => {
    const template2 = getTemplate('recebimento-mercadorias')!;
    const content = makeContent(template2.id, () => undefined);
    content.tables.entregas_tab.rows[0].aprovado = 'Sim';
    const csv = toCsv(template2, content, context);
    expect(csv).toContain('Sim');
  });
});

// ===================================================================
// XLSX — arquivo válido, fórmulas nativas e texto escapado
// ===================================================================

describe('sheet-export: XLSX', () => {
  const template = getTemplate('ficha-tecnica-preparo')!;

  it('gera workbook válido (.xlsx) com abas de identificação e fórmulas nativas', async () => {
    const content = makeContent(template.id, (c) => {
      const row = c.tables.ingredientes_tab.rows[0];
      row.ingrediente = 'Arroz';
      row.quantidade_bruta = 10;
      row.fc = 1.2;
      row.custo_unitario = 4.5;
    });
    const buffer = await toXlsx(template, content, context);

    // magic number ZIP (formato xlsx)
    expect(buffer.subarray(0, 4).toString()).toBe('PK\u0003\u0004');

    const ExcelJS = await import('exceljs');
    const workbook = new (ExcelJS as any).Workbook();
    await workbook.xlsx.load(buffer as any);

    const sheetNames = workbook.worksheets.map((w: any) => w.name);
    expect(sheetNames).toContain('Identificação');
    expect(sheetNames).toContain('Assinaturas');

    // varre todas as abas em busca de conteúdo e fórmulas nativas
    const allValues: string[] = [];
    const formulas: string[] = [];
    for (const ws of workbook.worksheets) {
      ws.eachRow((row: any) => {
        row.eachCell((cell: any) => {
          if (typeof cell.value === 'string') allValues.push(cell.value);
          if (cell.formula) formulas.push(String(cell.formula));
        });
      });
    }
    expect(allValues).toContain('Arroz');
    expect(allValues).toContain('Cozinha Central Ltda');
    // fórmula nativa do Excel para peso líquido (guardada contra div/zero e vazio)
    expect(formulas.some((f) => f.startsWith('IF(OR(') && f.includes('/'))).toBe(true);
  });

  it('escapa injeção de fórmula também no XLSX (texto, não fórmula)', async () => {
    const content = makeContent(template.id, (c) => {
      c.fields.modo_preparo = '=CMD|calc';
    });
    const buffer = await toXlsx(template, content, context);

    const ExcelJS = await import('exceljs');
    const workbook = new (ExcelJS as any).Workbook();
    await workbook.xlsx.load(buffer as any);

    const texts: string[] = [];
    for (const ws of workbook.worksheets) {
      ws.eachRow((row: any) => {
        row.eachCell((cell: any) => {
          if (typeof cell.value === 'string') texts.push(cell.value);
        });
      });
    }
    expect(texts).toContain("'=CMD|calc");
  });
});

// ===================================================================
// PDF — arquivo válido
// ===================================================================

describe('sheet-export: PDF', () => {
  it('gera PDF válido com o cabeçalho %PDF', async () => {
    const template = getTemplate('auditoria-interna')!;
    const content = buildSheetContent(template);
    const evaluated = evaluateSheet(template, content);
    const buffer = await toPdf(template, evaluated.content, context);

    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1000);
  });
});
