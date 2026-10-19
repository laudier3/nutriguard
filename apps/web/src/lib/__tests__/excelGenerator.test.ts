import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';

import { gerarPlanilhaBuffer, gerarPlanilhaCsv, gerarPlanilhaPdf } from '@/lib/excelGenerator';

// PNG 1x1 transparente (válida) para o teste de logotipo
const LOGO_1PX_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// JPEG 1x1 (válida) para o teste de extensão da logo
const LOGO_JPEG_1PX_BASE64 =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

async function abrir(buffer: Buffer): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook.worksheets[0];
}

async function abrirWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook;
}

describe('gerarPlanilhaBuffer — controle_diario', () => {
  it('gera a estrutura completa da referência', async () => {
    const buffer = await gerarPlanilhaBuffer({ modeloEscolhedo: 'controle_diario' });
    const ws = await abrir(buffer);

    expect(ws.name).toBe('Controle Diário');
    expect(ws.getCell('A1').value).toBe('CONTROLE DIÁRIO DE TEMPERATURAS');
    expect(ws.getCell('A2').value).toBe('SEMANAL: ___________________');
    expect(ws.getCell('D2').value).toBe('DATA DE INÍCIO DE SEMANA: 12 / 10 / 2026');
    expect(ws.getCell('J2').value).toBe('DATA DE FIM DE SEMANA: 18 / 10 / 2026');
    expect(ws.getCell('A3').value).toBe('EQUIPAMENTOS');
    expect(ws.getCell('B3').value).toBe('SEGUNDA');
    expect(ws.getCell('N3').value).toBe('DOMINGO');
    expect(ws.getCell('B4').value).toBe('Manhã');
    expect(ws.getCell('C4').value).toBe('Noite');
    expect(ws.getCell('O4').value).toBe('Noite'); // domingo/noite (15ª coluna)
  });

  it('preenche os 22 equipamentos com as medições da referência', async () => {
    const buffer = await gerarPlanilhaBuffer({ modeloEscolhedo: 'controle_diario' });
    const ws = await abrir(buffer);

    expect(ws.getCell('A5').value).toBe('Camera congelada');
    expect(ws.getCell('A26').value).toBe('Pista Quente - Buffet');
    expect(ws.getCell('A27').value).toBeNull();

    expect(ws.getCell('B5').value).toBe('-15ºc');
    expect(ws.getCell('M5').value).toBe('-16ºc');
    // 12ª medição: ""
    expect(ws.getCell('N5').value).toBe('');
    expect(ws.getCell('B15').value).toBe('82ºc'); // Estufa Quente
    expect(ws.getCell('B26').value).toBe('85ºc'); // Pista Quente
  });

  it('aplica o nome da empresa no título e na linha semanal', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'controle_diario',
      nomeEmpresa: 'Minha Empresa',
    });
    const ws = await abrir(buffer);

    expect(ws.getCell('A1').value).toBe('CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA');
    expect(ws.getCell('A2').value).toBe('SEMANAL: MINHA EMPRESA');
  });

  it('monta o rodapé de temperaturas ideais e as assinaturas da referência', async () => {
    const buffer = await gerarPlanilhaBuffer({ modeloEscolhedo: 'controle_diario' });
    const ws = await abrir(buffer);

    expect(ws.getCell('A28').value).toBe('TEMPERATURA IDEAL DOS EQUIPAMENTOS');
    expect(ws.getCell('A29').value).toBe('Pista Fria e Geladeira de 0ºC a 5ºC');
    expect(ws.getCell('D29').value).toBe('Freezers de -12ºC a -18ºC');
    expect(ws.getCell('G29').value).toBe('Estufa quente cozinha Acima 60ºC');
    expect(ws.getCell('K29').value).toBe('Pista quente de 80ºC a 90ºC');
    expect(String(ws.getCell('A31').value)).toContain('ATENÇÃO');
    expect(ws.getCell('A33').value).toBe('Funcionário Resp. Manhã: Marcia');
    expect(ws.getCell('E33').value).toBe('Funcionário Resp. Noite: Gerson');
    expect(ws.getCell('J33').value).toBe('Visto Do Gerente: OK');
  });
});

describe('gerarPlanilhaBuffer — buffet_frio', () => {
  it('gera a estrutura e os 49 itens da referência', async () => {
    const buffer = await gerarPlanilhaBuffer({ modeloEscolhedo: 'buffet_frio' });
    const ws = await abrir(buffer);

    expect(ws.name).toBe('Buffet Frio');
    expect(ws.getCell('A1').value).toBe('BUFFET FRIO');
    expect(ws.getCell('A2').value).toBe('CONTROLE TEMPERATURA');
    expect(ws.getCell('C2').value).toBe('Nutri In Ação');
    expect(ws.getCell('D2').value).toBe('ANO: 2026');
    expect(ws.getCell('A3').value).toBe('ALIMENTO / ITEM');
    expect(ws.getCell('B3').value).toBe('Data: 16 / 10 / 2026');
    expect(ws.getCell('D3').value).toBe('Data: 17 / 10 / 2026');
    expect(ws.getCell('B4').value).toBe('11:00 hs');
    expect(ws.getCell('C4').value).toBe('18:00 hs');
    expect(ws.getCell('D4').value).toBe('11:00 hs');
    expect(ws.getCell('E4').value).toBe('18:00 hs');

    expect(ws.getCell('A5').value).toBe('Abóbora');
    expect(ws.getCell('A53').value).toBe('Torta Holandesa');
    expect(ws.getCell('A54').value).toBeNull();

    expect(ws.getCell('B5').value).toBe('11.1');
    expect(ws.getCell('B6').value).toBe('—'); // Abobrinha
    // 4ª medição: ""
    expect(ws.getCell('E5').value).toBe('');
  });

  it('aplica o nome da empresa no título', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'buffet_frio',
      nomeEmpresa: 'Minha Empresa',
    });
    const ws = await abrir(buffer);

    expect(ws.getCell('A1').value).toBe('BUFFET FRIO - MINHA EMPRESA');
  });

  it('monta o rodapé de regras da referência', async () => {
    const buffer = await gerarPlanilhaBuffer({ modeloEscolhedo: 'buffet_frio' });
    const ws = await abrir(buffer);

    expect(ws.getCell('A55').value).toBe('Temperatura Ideal: 10ºC');
    expect(ws.getCell('D55').value).toBe('Máximo Exposição: 02 Horas');
    expect(ws.getCell('A56').value).toBe('Validade: 10ºC a 21ºC');
    expect(ws.getCell('D56').value).toBe('Máximo Exposição: 04 Horas');
    expect(ws.getCell('A57').value).toBe('Validade Abaixo: 10ºC');
    expect(ws.getCell('D57').value).toBe('Responsável Manhã/Noite: Marcia / Gerson');
  });
});

describe('gerarPlanilhaBuffer — logotipo', () => {
  it('insere a logo fornecida em base64 no topo da planilha', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'controle_diario',
      logoBase64: LOGO_1PX_BASE64,
    });
    const ws = await abrir(buffer);

    expect(ws.getImages().length).toBe(1);
  });

  it('aceita JPEG e grava a imagem com a extensão correta (não força png)', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'buffet_frio_preenchido',
      logoBase64: LOGO_JPEG_1PX_BASE64,
    });
    const wb = await abrirWorkbook(buffer);

    expect(wb.worksheets[0].getImages().length).toBe(1);
    const media = (wb.model as { media?: { extension?: string }[] }).media ?? [];
    expect(media.length).toBe(1);
    expect(media[0].extension).toBe('jpeg');
  });
});

describe('gerarPlanilhaBuffer — controle_temperaturas_preenchida', () => {
  it('gera o workbook com 2 abas (Controle Diário + Buffet Frio) como o arquivo de referência', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'controle_temperaturas_preenchida',
    });
    const wb = await abrirWorkbook(buffer);

    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['Controle Diário', 'Buffet Frio']);

    const cd = wb.worksheets[0];
    expect(cd.getCell('A1').value).toBe('CONTROLE DIÁRIO DE TEMPERATURAS'); // sem sufixo
    expect(cd.getCell('A2').value).toBe('SEMANAL: ___________________');
    expect(cd.getCell('D2').value).toBe('DATA DE INÍCIO DE SEMANA: 12 / 10 / 2026');
    expect(cd.getCell('J2').value).toBe('DATA DE FIM DE SEMANA: 18 / 10 / 2026');
    expect(cd.getCell('A3').value).toBe('EQUIPAMENTOS');
    expect(cd.getCell('A3').alignment?.wrapText).toBe(true);
    expect(cd.getCell('B3').value).toBe('SEGUNDA');
    expect(cd.getCell('B4').value).toBe('Manhã');
    expect(cd.getCell('O4').value).toBe('Noite');

    // 22 equipamentos com as medições da referência — TODAS as colunas preenchidas
    expect(cd.getCell('A5').value).toBe('Camera congelada');
    expect(cd.getCell('B5').value).toBe('-15ºc');
    expect(cd.getCell('M5').value).toBe('-16ºc'); // 12ª medição (sábado/noite)
    expect(cd.getCell('N5').value).toBe('-14ºc'); // domingo/manhã
    expect(cd.getCell('O5').value).toBe('-15ºc'); // domingo/noite
    expect(cd.getCell('A26').value).toBe('Pista Quente - Buffet');
    expect(cd.getCell('O26').value).toBe('84ºc');
    expect(cd.getCell('A27').value).toBeNull();

    // Rodapé e assinaturas
    expect(cd.getCell('A28').value).toBe('TEMPERATURA IDEAL DOS EQUIPAMENTOS');
    expect(cd.getCell('A29').value).toBe('Pista Fria e Geladeira de 0ºC a 5ºC');
    expect(cd.getCell('D29').value).toBe('Freezers de -12ºC a -18ºC');
    expect(cd.getCell('G29').value).toBe('Estufa quente cozinha Acima 60ºC');
    expect(cd.getCell('K29').value).toBe('Pista quente de 80ºC a 90ºC');
    expect(cd.getCell('A33').value).toBe('Funcionário Resp. Manhã: Marcia');
    expect(cd.getCell('E33').value).toBe('Funcionário Resp. Noite: Gerson');
    expect(cd.getCell('J33').value).toBe('Visto Do Gerente: OK');

    // Matriz totalmente preenchida (nenhuma célula vazia) + cabeçalho congelado + zebra
    for (let r = 5; r <= 26; r++) {
      for (let c = 2; c <= 15; c++) {
        expect(String(cd.getCell(r, c).value ?? '')).not.toBe('');
      }
    }
    expect(cd.views[0]?.state).toBe('frozen');
    expect(
      String((cd.getCell(6, 1).fill as { fgColor?: { argb?: string } })?.fgColor?.argb ?? '').toUpperCase(),
    ).toContain('F9FAFB');

    // Segunda aba: Buffet Frio FRATELLI
    const bf = wb.worksheets[1];
    expect(bf.getCell('A1').value).toBe('BUFFET FRIO');
    expect(bf.getCell('C2').value).toBe('Nutri In Ação');
    expect(bf.getCell('A53').value).toBe('Torta Holandesa');
    expect(bf.getCell('A55').value).toBe('Temperatura Ideal: 10ºC');
    expect(bf.getCell('D57').value).toBe('Responsável Manhã/Noite: Marcia / Gerson');

    // 4ª coluna preenchida em todas as linhas + cabeçalho congelado
    for (let r = 5; r <= 53; r++) {
      expect(String(bf.getCell(r, 4).value ?? '')).not.toBe('');
    }
    expect(bf.views[0]?.state).toBe('frozen');
  });

  it('aplica nomeEmpresa no título das duas abas e a logo nas duas abas', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'controle_temperaturas_preenchida',
      nomeEmpresa: 'Outra Empresa',
      logoBase64: LOGO_1PX_BASE64,
    });
    const wb = await abrirWorkbook(buffer);

    expect(wb.worksheets[0].getCell('A1').value).toBe('CONTROLE DIÁRIO DE TEMPERATURAS - OUTRA EMPRESA');
    expect(wb.worksheets[0].getCell('A2').value).toBe('SEMANAL: OUTRA EMPRESA');
    expect(wb.worksheets[1].getCell('A1').value).toBe('BUFFET FRIO - OUTRA EMPRESA');
    expect(wb.worksheets[0].getImages().length).toBe(1);
    expect(wb.worksheets[1].getImages().length).toBe(1);
  });
});

describe('gerarPlanilhaBuffer — buffet_frio_preenchido', () => {
  it('gera a aba única Buffet Frio como o arquivo de referência', async () => {
    const buffer = await gerarPlanilhaBuffer({
      modeloEscolhedo: 'buffet_frio_preenchido',
    });
    const ws = await abrir(buffer);

    expect(ws.name).toBe('Buffet Frio');
    expect(ws.getCell('A1').value).toBe('BUFFET FRIO');
    expect(ws.getCell('A2').value).toBe('CONTROLE TEMPERATURA');
    expect(ws.getCell('C2').value).toBe('Nutri In Ação');
    expect(ws.getCell('D2').value).toBe('ANO: 2026');
    expect(ws.getCell('B3').value).toBe('Data: 16 / 10 / 2026');
    expect(ws.getCell('D3').value).toBe('Data: 17 / 10 / 2026');
    expect(ws.getCell('B4').value).toBe('11:00 hs');
    expect(ws.getCell('E4').value).toBe('18:00 hs');

    expect(ws.getCell('A5').value).toBe('Abóbora');
    expect(ws.getCell('B5').value).toBe('11.1');
    expect(ws.getCell('E5').value).toBe('13.5'); // 4ª medição (18:00 do 2º dia)
    expect(ws.getCell('A53').value).toBe('Torta Holandesa');
    expect(ws.getCell('A54').value).toBeNull();

    expect(ws.getCell('A55').value).toBe('Temperatura Ideal: 10ºC');
    expect(ws.getCell('D55').value).toBe('Máximo Exposição: 02 Horas');
    expect(ws.getCell('A56').value).toBe('Validade: 10ºC a 21ºC');
    expect(ws.getCell('D56').value).toBe('Máximo Exposição: 04 Horas');
    expect(ws.getCell('A57').value).toBe('Validade Abaixo: 10ºC');
    expect(ws.getCell('D57').value).toBe('Responsável Manhã/Noite: Marcia / Gerson');
  });
});


describe('gerarPlanilhaCsv', () => {
  it('gera CSV da aba única com separador ; , BOM UTF-8 e sem FRATELLI', async () => {
    const buf = await gerarPlanilhaCsv({ modeloEscolhedo: 'buffet_frio_preenchido' });
    const texto = buf.toString('utf8');

    expect(texto.startsWith('\ufeff')).toBe(true);
    expect(texto).toContain('BUFFET FRIO');
    expect(texto).toContain('Abóbora');
    expect(texto).toContain('Torta Holandesa');
    expect(texto).toContain(';');
    expect(texto).not.toContain('FRATELLI');
  });

  it('gera CSV com as duas abas em seções para o controle preenchido', async () => {
    const buf = await gerarPlanilhaCsv({ modeloEscolhedo: 'controle_temperaturas_preenchida' });
    const texto = buf.toString('utf8');

    expect(texto).toContain('=== Controle Diário ===');
    expect(texto).toContain('=== Buffet Frio ===');
    expect(texto).toContain('SEMANAL: ___________________');
    expect(texto).not.toContain('FRATELLI');
  });

  it('aplica o nome da empresa nos modelos base', async () => {
    const buf = await gerarPlanilhaCsv({
      modeloEscolhedo: 'controle_diario',
      nomeEmpresa: 'Minha Empresa',
    });
    expect(buf.toString('utf8')).toContain('CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA');
  });
});

describe('gerarPlanilhaPdf', () => {
  it('gera PDF válido para os quatro modelos', async () => {
    const modelos = [
      'controle_diario',
      'buffet_frio',
      'controle_temperaturas_preenchida',
      'buffet_frio_preenchido',
    ] as const;

    for (const modelo of modelos) {
      const buf = await gerarPlanilhaPdf({ modeloEscolhedo: modelo });
      expect(buf.subarray(0, 5).toString('ascii'), modelo).toBe('%PDF-');
      expect(buf.length, modelo).toBeGreaterThan(2000);
    }
  });

  it('cabe em uma página por aba (sem páginas extras)', async () => {
    const esperado: Record<string, number> = {
      controle_diario: 1,
      buffet_frio: 1,
      controle_temperaturas_preenchida: 2, // duas abas = duas páginas
      buffet_frio_preenchido: 1,
    };

    for (const [modelo, paginas] of Object.entries(esperado)) {
      const buf = await gerarPlanilhaPdf({
        modeloEscolhedo: modelo as
          | 'controle_diario'
          | 'buffet_frio'
          | 'controle_temperaturas_preenchida'
          | 'buffet_frio_preenchido',
      });
      const m = buf.toString('latin1').match(/\/Type\s*\/Pages[^>]*\/Count\s+(\d+)/);
      const count = m ? Number(m[1]) : 0;
      expect(count, modelo).toBe(paginas);
    }
  });

  it('embute o logotipo e o nome da empresa no PDF', async () => {
    const semLogo = await gerarPlanilhaPdf({ modeloEscolhedo: 'controle_diario' });
    const comLogo = await gerarPlanilhaPdf({
      modeloEscolhedo: 'controle_diario',
      nomeEmpresa: 'Minha Empresa',
      logoBase64: `data:image/png;base64,${LOGO_1PX_BASE64}`,
    });

    // O PDF com logo embute a imagem como XObject
    expect(comLogo.toString('latin1')).toContain('/Image');
    expect(comLogo.length).toBeGreaterThan(semLogo.length);
  });
});
