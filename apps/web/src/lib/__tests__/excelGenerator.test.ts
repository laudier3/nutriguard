import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';

import { gerarPlanilhaBuffer } from '@/lib/excelGenerator';

// PNG 1x1 transparente (válida) para o teste de logotipo
const LOGO_1PX_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

async function abrir(buffer: Buffer): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook.worksheets[0];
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
});
