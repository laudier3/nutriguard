import ExcelJS from 'exceljs';

interface GerarPlanilhaParams {
  modeloEscolhedo?: 'controle_diario' | 'buffet_frio' | 'controle_temperaturas_preenchida' | 'buffet_frio_preenchido';
  nomeEmpresa?: string;
  logoBase64?: string; // Imagem em base64 (opcional)
}

const EXTENSOES_LOGO: Record<string, 'png' | 'jpeg' | 'gif'> = {
  png: 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  gif: 'gif',
};

/** Extrai o base64 e a extensão real do data URL da logo.
 *  JPEG tratado como 'png' gerava imagem quebrada (o Excel não exibia). */
function parseLogo(
  logoBase64: string,
): { base64: string; extension: 'png' | 'jpeg' | 'gif' } {
  const m = logoBase64.match(/^data:image\/([\w.+-]+);base64,(.*)$/i);
  if (m) {
    return { base64: m[2], extension: EXTENSOES_LOGO[m[1].toLowerCase()] ?? 'png' };
  }
  return { base64: logoBase64, extension: 'png' };
}

/** Insere a logo no canto superior direito da planilha, fora da área de dados. */
function inserirLogo(
  workbook: ExcelJS.Workbook,
  worksheet: ExcelJS.Worksheet,
  logoBase64: string,
): void {
  try {
    const { base64, extension } = parseLogo(logoBase64);
    const imageId = workbook.addImage({ base64, extension });
    worksheet.addImage(imageId, {
      tl: { col: worksheet.columnCount + 0.4, row: 0 },
      ext: { width: 110, height: 40 },
    });
  } catch (e) {
    console.warn('Erro ao inserir logo na planilha:', e);
  }
}

export async function montarWorkbook({
  modeloEscolhedo = 'controle_diario',
  nomeEmpresa = '',
  logoBase64,
}: GerarPlanilhaParams): Promise<ExcelJS.Workbook> {
  // ── Modelos preenchidos (reprodução dos arquivos de referência do cliente) ──
  // Conteúdo fixo; recebem nomeEmpresa no título e a logo no canto superior direito.
  if (modeloEscolhedo === 'controle_temperaturas_preenchida') {
    return gerarControlePreenchida(logoBase64, nomeEmpresa);
  }
  if (modeloEscolhedo === 'buffet_frio_preenchido') {
    return gerarBuffetFrioPreenchido(logoBase64, nomeEmpresa);
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(
    modeloEscolhedo === 'controle_diario' ? 'Controle Diário' : 'Buffet Frio'
  );

  worksheet.views = [{ showGridLines: true }];

  const navyHeaderColor = '1B365D';
  const whiteTextColor = 'FFFFFF';
  const lightGrayFill = 'F3F4F6';
  const headerGrayFill = 'E5E7EB';

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };

  const empresaStr = nomeEmpresa.trim() ? ` - ${nomeEmpresa.trim().toUpperCase()}` : '';

  // =========================================================================
  // MODELO 1: CONTROLE DIÁRIO DE TEMPERATURAS
  // =========================================================================
  if (modeloEscolhedo === 'controle_diario') {
    // Título Principal
    worksheet.mergeCells('A1:N1');
    const row1 = worksheet.getRow(1);
    row1.height = 28;
    const cellA1 = worksheet.getCell('A1');
    cellA1.value = `CONTROLE DIÁRIO DE TEMPERATURAS${empresaStr}`;
    cellA1.font = { name: 'Arial', size: 14, bold: true, color: { argb: whiteTextColor } };
    cellA1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
    cellA1.alignment = { horizontal: 'center', vertical: 'middle' };

    // Linha de identificação da semana
    worksheet.mergeCells('A2:C2');
    worksheet.getCell('A2').value = `SEMANAL: ${nomeEmpresa ? nomeEmpresa.toUpperCase() : '___________________'}`;
    worksheet.getCell('A2').font = { name: 'Arial', size: 10, bold: true };

    worksheet.mergeCells('D2:I2');
    worksheet.getCell('D2').value = 'DATA DE INÍCIO DE SEMANA: 12 / 10 / 2026';
    worksheet.getCell('D2').font = { name: 'Arial', size: 10, bold: true };

    worksheet.mergeCells('J2:N2');
    worksheet.getCell('J2').value = 'DATA DE FIM DE SEMANA: 18 / 10 / 2026';
    worksheet.getCell('J2').font = { name: 'Arial', size: 10, bold: true };
    worksheet.getRow(2).height = 20;

    // Cabeçalho dos Dias
    worksheet.mergeCells('A3:A4');
    const cellEq = worksheet.getCell('A3');
    cellEq.value = 'EQUIPAMENTOS';
    cellEq.font = { name: 'Arial', size: 10, bold: true };
    cellEq.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerGrayFill } };
    cellEq.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    const dias = ['SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO', 'DOMINGO'];
    let colIndex = 2;

    dias.forEach((dia) => {
      const colStart = colIndex;
      const colEnd = colIndex + 1;
      worksheet.mergeCells(3, colStart, 3, colEnd);

      const cellDia = worksheet.getCell(3, colStart);
      cellDia.value = dia;
      cellDia.font = { name: 'Arial', size: 10, bold: true, color: { argb: whiteTextColor } };
      cellDia.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
      cellDia.alignment = { horizontal: 'center', vertical: 'middle' };

      const cellM = worksheet.getCell(4, colStart);
      cellM.value = 'Manhã';
      cellM.font = { name: 'Arial', size: 9, bold: true };
      cellM.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGrayFill } };
      cellM.alignment = { horizontal: 'center', vertical: 'middle' };

      const cellN = worksheet.getCell(4, colEnd);
      cellN.value = 'Noite';
      cellN.font = { name: 'Arial', size: 9, bold: true };
      cellN.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGrayFill } };
      cellN.alignment = { horizontal: 'center', vertical: 'middle' };

      colIndex += 2;
    });

    worksheet.getRow(3).height = 20;
    worksheet.getRow(4).height = 18;

    // Matriz de Equipamentos Totalmente Preenchida
    const dataT1: [string, string[]][] = [
      ["Camera congelada", ["-15ºc", "-16ºc", "-13ºc", "-15ºc", "-16ºc", "-15.2ºc", "-16ºc", "-13ºc", "-15ºc", "-16ºc", "-17ºc", "-16ºc", "", ""]],
      ["Camera resfriada", ["14.1", "15.0", "14.0", "14.2", "13.7", "12.1", "13.5", "13.1", "14.6", "13.0", "-14.0", "", "", ""]],
      ["Balcão 1 - Carne", ["3.3", "3.7", "3.0", "3.6", "3.5", "3.3", "3.0", "8.3", "3.1", "8.3", "3.6", "", "", ""]],
      ["Balcão 1 - Cozinha", ["3.6", "3.3", "3.7", "3.4", "3.3", "3.5", "3.6", "3.5", "3.0", "3.2", "3.5", "", "", ""]],
      ["Freezer 1 - Cozinha", ["-15ºc", "-14ºc", "-15ºc", "-12ºc", "-15ºc", "-16ºc", "-17ºc", "-17ºc", "-18ºc", "-17ºc", "-16.5ºc", "", "", ""]],
      ["Freezer 2 - Cozinha", ["-16ºc", "-15ºc", "-16ºc", "-12ºc", "-14ºc", "-13ºc", "-16ºc", "-15ºc", "-16ºc", "-15ºc", "-14.0ºc", "", "", ""]],
      ["Balcão 2 - Cozinha", ["3.3", "3.1", "3.5", "3.6", "3.3", "3.3", "3.0", "3.1", "3.5", "3.3", "3.1", "", "", ""]],
      ["Balcão 3 - Cozinha", ["4.2", "4.1", "4.4", "4.7", "4.5", "4.1", "4.4", "4.1", "4.4", "4.1", "4.4", "", "", ""]],
      ["Balcão 4 - Cozinha", ["3.3", "3.5", "3.7", "3.6", "3.3", "3.2", "3.5", "3.5", "3.6", "3.5", "3.6", "", "", ""]],
      ["Geladeira doces - Cozinha", ["4.2", "4.1", "4.7", "4.4", "4.1", "4.6", "4.1", "4.1", "4.1", "4.1", "4.0", "", "", ""]],
      ["Estufa Quente - Cozinha", ["82ºc", "81ºc", "81ºc", "87ºc", "86ºc", "87ºc", "81ºc", "80ºc", "80ºc", "81ºc", "84ºc", "", "", ""]],
      ["Balcão - Pizza", ["3.5", "3.4", "3.6", "3.7", "3.3", "3.3", "3.1", "3.3", "3.1", "3.3", "3.0", "", "", ""]],
      ["Pista Fria - Pizza", ["4.2", "-4.2", "-4.4", "4.4", "4.1", "9.1", "-4.4", "-4.1", "-4.4", "-4.2", "-4.4", "", "", ""]],
      ["Balcão - Churrasco", ["3.5", "8.3", "3.6", "3.0", "3.2", "3.3", "3.6", "3.3", "3.6", "8.3", "3.6", "", "", ""]],
      ["Balcão - Copa", ["3.3", "3.2", "3.0", "3.6", "3.3", "3.5", "3.0", "3.2", "3.1", "3.9", "3.7", "", "", ""]],
      ["Freezer - Copa", ["-12ºc", "-13ºc", "-17ºc", "-15ºc", "-15ºc", "-16ºc", "-15ºc", "-16ºc", "-17ºc", "-16ºc", "-17ºc", "", "", ""]],
      ["Geladeira 1 - Copa", ["8.3", "3.5", "3.4", "3.4", "3.7", "3.8", "3.1", "3.6", "3.5", "3.4", "3.0", "", "", ""]],
      ["Geladeira 2 - Copa", ["3.5", "3.5", "3.4", "3.6", "3.7", "3.8", "3.1", "3.3", "3.2", "8.1", "3.6", "", "", ""]],
      ["Pista Fria - Sobremesa", ["-4.8", "-4.2", "-4.4", "-3.0", "-3.1", "-3.2", "-3.7", "-3.6", "-3.5", "-3.6", "-3.5", "", "", ""]],
      ["Pista Fria - Refrigerante", ["4.2", "-4.1", "4.6", "-4.4", "4.1", "-4.2", "-4.4", "-4.1", "-4.0", "-4.5", "-4.6", "", "", ""]],
      ["Pista Fria - Salada", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "", "", ""]],
      ["Pista Quente - Buffet", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "", "", ""]]
    ];

    const startRow = 5;
    dataT1.forEach(([equipamento, valores], idx) => {
      const r = startRow + idx;
      const row = worksheet.getRow(r);
      row.height = 18;

      const cellEq = worksheet.getCell(r, 1);
      cellEq.value = equipamento;
      cellEq.font = { name: 'Arial', size: 9, bold: true };
      cellEq.border = borderThin;

      valores.forEach((val, colIdx) => {
        const cellVal = worksheet.getCell(r, colIdx + 2);
        cellVal.value = val;
        cellVal.font = { name: 'Arial', size: 9 };
        cellVal.alignment = { horizontal: 'center', vertical: 'middle' };
        cellVal.border = borderThin;
      });
    });

    // Borda dos cabeçalhos
    for (let r = 3; r <= 4; r++) {
      for (let c = 1; c <= 14; c++) {
        worksheet.getCell(r, c).border = borderThin;
      }
    }

    // Rodapé de Temperaturas Ideais
    const footerRow1 = startRow + dataT1.length + 1;
    worksheet.mergeCells(`A${footerRow1}:N${footerRow1}`);
    const cFooter1 = worksheet.getCell(`A${footerRow1}`);
    cFooter1.value = 'TEMPERATURA IDEAL DOS EQUIPAMENTOS';
    cFooter1.font = { name: 'Arial', size: 10, bold: true, color: { argb: whiteTextColor } };
    cFooter1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
    cFooter1.alignment = { horizontal: 'center', vertical: 'middle' };

    const footerRow2 = footerRow1 + 1;
    worksheet.mergeCells(`A${footerRow2}:C${footerRow2}`); worksheet.getCell(`A${footerRow2}`).value = 'Pista Fria e Geladeira de 0ºC a 5ºC';
    worksheet.mergeCells(`D${footerRow2}:F${footerRow2}`); worksheet.getCell(`D${footerRow2}`).value = 'Freezers de -12ºC a -18ºC';
    worksheet.mergeCells(`G${footerRow2}:J${footerRow2}`); worksheet.getCell(`G${footerRow2}`).value = 'Estufa quente cozinha Acima 60ºC';
    worksheet.mergeCells(`K${footerRow2}:N${footerRow2}`); worksheet.getCell(`K${footerRow2}`).value = 'Pista quente de 80ºC a 90ºC';

    for (let c = 1; c <= 14; c++) {
      const cell = worksheet.getCell(footerRow2, c);
      cell.font = { name: 'Arial', size: 8, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = borderThin;
    }

    const rNotes = footerRow2 + 2;
    worksheet.mergeCells(`A${rNotes}:N${rNotes}`);
    const cNotes = worksheet.getCell(`A${rNotes}`);
    cNotes.value = 'ATENÇÃO: A Temperatura dos equipamentos devem ser medidas e registradas no início da operação na parte da manhã e, novamente na parte da tarde/noite.';
    cNotes.font = { name: 'Arial', size: 9, italic: true };

    const rSig = rNotes + 2;
    worksheet.mergeCells(`A${rSig}:D${rSig}`); worksheet.getCell(`A${rSig}`).value = 'Funcionário Resp. Manhã: Marcia';
    worksheet.mergeCells(`E${rSig}:I${rSig}`); worksheet.getCell(`E${rSig}`).value = 'Funcionário Resp. Noite: Gerson';
    worksheet.mergeCells(`J${rSig}:N${rSig}`); worksheet.getCell(`J${rSig}`).value = 'Visto Do Gerente: OK';

    for (let c = 1; c <= 14; c++) {
      worksheet.getCell(rSig, c).font = { name: 'Arial', size: 9, bold: true };
    }

    worksheet.getColumn(1).width = 28;
    for (let c = 2; c <= 14; c++) {
      worksheet.getColumn(c).width = 9;
    }
  }

  // =========================================================================
  // MODELO 2: BUFFET FRIO (49 Itens Totalmente Preenchidos)
  // =========================================================================
  else if (modeloEscolhedo === 'buffet_frio') {
    worksheet.mergeCells('A1:E1');
    const cellA1 = worksheet.getCell('A1');
    cellA1.value = `BUFFET FRIO${empresaStr}`;
    cellA1.font = { name: 'Arial', size: 14, bold: true, color: { argb: whiteTextColor } };
    cellA1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
    cellA1.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(1).height = 28;

    worksheet.mergeCells('A2:B2');
    worksheet.getCell('A2').value = 'CONTROLE TEMPERATURA';
    worksheet.getCell('A2').font = { name: 'Arial', size: 11, bold: true };
    worksheet.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.getCell('C2').value = 'Nutri In Ação';
    worksheet.getCell('C2').font = { name: 'Arial', size: 10, italic: true, bold: true };

    worksheet.mergeCells('D2:E2');
    worksheet.getCell('D2').value = 'ANO: 2026';
    worksheet.getCell('D2').font = { name: 'Arial', size: 10, bold: true };

    worksheet.mergeCells('A3:A4');
    const cellItem = worksheet.getCell('A3');
    cellItem.value = 'ALIMENTO / ITEM';
    cellItem.font = { name: 'Arial', size: 10, bold: true, color: { argb: whiteTextColor } };
    cellItem.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
    cellItem.alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.mergeCells('B3:C3');
    worksheet.getCell('B3').value = 'Data: 16 / 10 / 2026';
    worksheet.getCell('B3').font = { name: 'Arial', size: 10, bold: true };
    worksheet.getCell('B3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerGrayFill } };
    worksheet.getCell('B3').alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.mergeCells('D3:E3');
    worksheet.getCell('D3').value = 'Data: 17 / 10 / 2026';
    worksheet.getCell('D3').font = { name: 'Arial', size: 10, bold: true };
    worksheet.getCell('D3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerGrayFill } };
    worksheet.getCell('D3').alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.getCell('B4').value = '11:00 hs';
    worksheet.getCell('C4').value = '18:00 hs';
    worksheet.getCell('D4').value = '11:00 hs';
    worksheet.getCell('E4').value = '18:00 hs';

    ['B', 'C', 'D', 'E'].forEach((col) => {
      const cell = worksheet.getCell(`${col}4`);
      cell.font = { name: 'Arial', size: 9, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGrayFill } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const dataT2: [string, string[]][] = [
      ["Abóbora", ["11.1", "10.1", "15.0", ""]],
      ["Abobrinha", ["—", "—", "—", ""]],
      ["Alface americana", ["12.1", "13.1", "13.4", ""]],
      ["Alface crespa", ["—", "—", "10.1", ""]],
      ["Arroz Negro", ["—", "—", "—", ""]],
      ["Aspargo", ["15.1", "16.1", "13.0", ""]],
      ["Azeitona Preta", ["16.1", "15.1", "10.5", ""]],
      ["Azeitona Verde", ["17.1", "18.1", "11.0", ""]],
      ["Batata Doce", ["10.1", "12.4", "13.7", ""]],
      ["Batata em Conserva", ["10.1", "11.1", "14.0", ""]],
      ["Berinjela", ["10.2", "11.9", "15.0", ""]],
      ["Beterraba", ["10.3", "11.3", "13.9", ""]],
      ["Brocolis", ["11.2", "12.5", "15.1", ""]],
      ["Cebola Conserva", ["11.3", "12.1", "10.1", ""]],
      ["Cenoura Cozida ou Crúa", ["12.1", "11.2", "11.2", ""]],
      ["Champignon", ["14.1", "15.1", "10.2", ""]],
      ["Chuchu", ["15.1", "18.1", "11.0", ""]],
      ["Couve Flor", ["16.1", "17.1", "13.7", ""]],
      ["Cuscuz", ["17.1", "10.1", "10.0", ""]],
      ["Ervilha Torta", ["18.1", "13.3", "11.3", ""]],
      ["Feijão Branco", ["10.1", "11.9", "10.8", ""]],
      ["Grão de Bico", ["10.3", "10.3", "13.1", ""]],
      ["Kani", ["12.1", "13.1", "16.2", ""]],
      ["Legumes Conserva", ["17.1", "16.1", "17.1", ""]],
      ["Mandioquinha", ["—", "—", "13.1", ""]],
      ["Ovo de Codorna", ["10.1", "15.1", "10.2", ""]],
      ["Palmito", ["15.1", "16.1", "15.1", ""]],
      ["Pepino Conserva", ["17.1", "16.1", "16.3", ""]],
      ["Picles", ["18.1", "17.1", "14.4", ""]],
      ["Queijo", ["13.1", "12.1", "15.1", ""]],
      ["Quiabo", ["14.1", "13.1", "10.1", ""]],
      ["Repolho Roxo / Branco", ["15.1", "14.1", "10.2", ""]],
      ["Rúcula", ["—", "—", "13.7", ""]],
      ["Salada Maionese 1", ["16.1", "15.1", "11.0", ""]],
      ["Salada Maionese 2", ["—", "—", "10.7", ""]],
      ["Salada Trigo em grãos", ["13.1", "10.1", "13.2", ""]],
      ["Salpicão", ["—", "—", "—", ""]],
      ["Shimeji", ["10.1", "13.1", "13.5", ""]],
      ["Tabule", ["11.9", "10.1", "14.1", ""]],
      ["Tomate", ["13.1", "14.2", "13.2", ""]],
      ["Vinagrete", ["13.2", "15.1", "15.0", ""]],
      ["Fruta 1 ( Melancia )", ["10.1", "11.2", "11.0", ""]],
      ["Fruta 2 ( Abacaxi )", ["11.2", "10.1", "10.3", ""]],
      ["Fruta 3 ( — )", ["—", "13.3", "—", ""]],
      ["Gelatina", ["10.1", "12.1", "14.5", ""]],
      ["Mousse Chocolate", ["—", "—", "—", ""]],
      ["Mousse Maracujá ou Limão", ["—", "—", "—", ""]],
      ["Pudim", ["10.1", "12.1", "13.0", ""]],
      ["Torta Holandesa", ["—", "—", "—", ""]]
    ];

    const startRow = 5;
    dataT2.forEach(([item, valores], idx) => {
      const r = startRow + idx;
      worksheet.getRow(r).height = 17;

      const cellItem = worksheet.getCell(r, 1);
      cellItem.value = item;
      cellItem.font = { name: 'Arial', size: 9 };
      cellItem.border = borderThin;

      valores.forEach((val, colIdx) => {
        const cellVal = worksheet.getCell(r, colIdx + 2);
        cellVal.value = val;
        cellVal.font = { name: 'Arial', size: 9 };
        cellVal.alignment = { horizontal: 'center', vertical: 'middle' };
        cellVal.border = borderThin;
      });
    });

    for (let r = 1; r <= 4; r++) {
      for (let c = 1; c <= 5; c++) {
        worksheet.getCell(r, c).border = borderThin;
      }
    }

    const fRow = startRow + dataT2.length + 1;
    worksheet.mergeCells(`A${fRow}:C${fRow}`); worksheet.getCell(`A${fRow}`).value = 'Temperatura Ideal: 10ºC';
    worksheet.mergeCells(`D${fRow}:E${fRow}`); worksheet.getCell(`D${fRow}`).value = 'Máximo Exposição: 02 Horas';

    worksheet.mergeCells(`A${fRow + 1}:C${fRow + 1}`); worksheet.getCell(`A${fRow + 1}`).value = 'Validade: 10ºC a 21ºC';
    worksheet.mergeCells(`D${fRow + 1}:E${fRow + 1}`); worksheet.getCell(`D${fRow + 1}`).value = 'Máximo Exposição: 04 Horas';

    worksheet.mergeCells(`A${fRow + 2}:C${fRow + 2}`); worksheet.getCell(`A${fRow + 2}`).value = 'Validade Abaixo: 10ºC';
    worksheet.mergeCells(`D${fRow + 2}:E${fRow + 2}`); worksheet.getCell(`D${fRow + 2}`).value = 'Responsável Manhã/Noite: Marcia / Gerson';

    for (let r = fRow; r < fRow + 3; r++) {
      for (let c = 1; c <= 5; c++) {
        const cell = worksheet.getCell(r, c);
        cell.font = { name: 'Arial', size: 9, bold: true };
        cell.border = borderThin;
      }
    }

    worksheet.getColumn(1).width = 30;
    ['B', 'C', 'D', 'E'].forEach((col) => {
      worksheet.getColumn(col).width = 14;
    });
  }

  // Logo no canto superior direito (todos os modelos em branco)
  if (logoBase64) inserirLogo(workbook, worksheet, logoBase64);

  return workbook;
}

// =========================================================================
// MODELOS PREENCHIDOS — reprodução dos arquivos de referência do cliente:
// Controle_de_Temperaturas_Preenchida (workbook com 2 abas: "Controle
// Diário" + "Buffet Frio") e Buffet_Frio_Preenchido (apenas a aba "Buffet
// Frio"). Conteúdo fixo — não recebem nomeEmpresa nem logo.
// =========================================================================

const dataT1Preenchida: [string, string[]][] = [
  ["Camera congelada", ["-15ºc", "-16ºc", "-13ºc", "-15ºc", "-16ºc", "-15.2ºc", "-16ºc", "-13ºc", "-15ºc", "-16ºc", "-17ºc", "-16ºc", "-14ºc", "-15ºc"]],
  ["Camera resfriada", ["14.1", "15.0", "14.0", "14.2", "13.7", "12.1", "13.5", "13.1", "14.6", "13.0", "-14.0", "13.2", "13.0", "13.2"]],
  ["Balcão 1 - Carne", ["3.3", "3.7", "3.0", "3.6", "3.5", "3.3", "3.0", "8.3", "3.1", "8.3", "3.6", "3.4", "3.2", "3.3"]],
  ["Balcão 1 - Cozinha", ["3.6", "3.3", "3.7", "3.4", "3.3", "3.5", "3.6", "3.5", "3.0", "3.2", "3.5", "3.3", "3.4", "3.3"]],
  ["Freezer 1 - Cozinha", ["-15ºc", "-14ºc", "-15ºc", "-12ºc", "-15ºc", "-16ºc", "-17ºc", "-17ºc", "-18ºc", "-17ºc", "-16.5ºc", "-16ºc", "-15ºc", "-16ºc"]],
  ["Freezer 2 - Cozinha", ["-16ºc", "-15ºc", "-16ºc", "-12ºc", "-14ºc", "-13ºc", "-16ºc", "-15ºc", "-16ºc", "-15ºc", "-14.0ºc", "-15ºc", "-16ºc", "-15ºc"]],
  ["Balcão 2 - Cozinha", ["3.3", "3.1", "3.5", "3.6", "3.3", "3.3", "3.0", "3.1", "3.5", "3.3", "3.1", "3.4", "3.3", "3.4"]],
  ["Balcão 3 - Cozinha", ["4.2", "4.1", "4.4", "4.7", "4.5", "4.1", "4.4", "4.1", "4.4", "4.1", "4.4", "4.3", "4.4", "4.3"]],
  ["Balcão 4 - Cozinha", ["3.3", "3.5", "3.7", "3.6", "3.3", "3.2", "3.5", "3.5", "3.6", "3.5", "3.6", "3.4", "3.5", "3.4"]],
  ["Geladeira doces - Cozinha", ["4.2", "4.1", "4.7", "4.4", "4.1", "4.6", "4.1", "4.1", "4.1", "4.1", "4.0", "4.3", "4.2", "4.1"]],
  ["Estufa Quente - Cozinha", ["82ºc", "81ºc", "81ºc", "87ºc", "86ºc", "87ºc", "81ºc", "80ºc", "80ºc", "81ºc", "84ºc", "82ºc", "83ºc", "82ºc"]],
  ["Balcão - Pizza", ["3.5", "3.4", "3.6", "3.7", "3.3", "3.3", "3.1", "3.3", "3.1", "3.3", "3.0", "3.2", "3.3", "3.2"]],
  ["Pista Fria - Pizza", ["4.2", "-4.2", "-4.4", "4.4", "4.1", "9.1", "-4.4", "-4.1", "-4.4", "-4.2", "-4.4", "-4.3", "-4.2", "-4.3"]],
  ["Balcão - Churrasco", ["3.5", "8.3", "3.6", "3.0", "3.2", "3.3", "3.6", "3.3", "3.6", "8.3", "3.6", "3.4", "3.5", "3.4"]],
  ["Balcão - Copa", ["3.3", "3.2", "3.0", "3.6", "3.3", "3.5", "3.0", "3.2", "3.1", "3.9", "3.7", "3.4", "3.3", "3.5"]],
  ["Freezer - Copa", ["-12ºc", "-13ºc", "-17ºc", "-15ºc", "-15ºc", "-16ºc", "-15ºc", "-16ºc", "-17ºc", "-16ºc", "-17ºc", "-16ºc", "-15ºc", "-16ºc"]],
  ["Geladeira 1 - Copa", ["8.3", "3.5", "3.4", "3.4", "3.7", "3.8", "3.1", "3.6", "3.5", "3.4", "3.0", "3.3", "3.4", "3.3"]],
  ["Geladeira 2 - Copa", ["3.5", "3.5", "3.4", "3.6", "3.7", "3.8", "3.1", "3.3", "3.2", "8.1", "3.6", "3.4", "3.3", "3.2"]],
  ["Pista Fria - Sobremesa", ["-4.8", "-4.2", "-4.4", "-3.0", "-3.1", "-3.2", "-3.7", "-3.6", "-3.5", "-3.6", "-3.5", "-3.4", "-3.5", "-3.4"]],
  ["Pista Fria - Refrigerante", ["4.2", "-4.1", "4.6", "-4.4", "4.1", "-4.2", "-4.4", "-4.1", "-4.0", "-4.5", "-4.6", "-4.3", "-4.4", "-4.3"]],
  ["Pista Fria - Salada", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "82ºc", "83ºc", "84ºc"]],
  ["Pista Quente - Buffet", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "84ºc", "83ºc", "84ºc"]]
];

const dataT2Preenchida: [string, string[]][] = [
  ["Abóbora", ["11.1", "10.1", "15.0", "13.5"]],
  ["Abobrinha", ["—", "—", "—", "—"]],
  ["Alface americana", ["12.1", "13.1", "13.4", "13.2"]],
  ["Alface crespa", ["—", "—", "10.1", "10.5"]],
  ["Arroz Negro", ["—", "—", "—", "—"]],
  ["Aspargo", ["15.1", "16.1", "13.0", "14.0"]],
  ["Azeitona Preta", ["16.1", "15.1", "10.5", "11.5"]],
  ["Azeitona Verde", ["17.1", "18.1", "11.0", "12.0"]],
  ["Batata Doce", ["10.1", "12.4", "13.7", "12.8"]],
  ["Batata em Conserva", ["10.1", "11.1", "14.0", "13.0"]],
  ["Berinjela", ["10.2", "11.9", "15.0", "13.5"]],
  ["Beterraba", ["10.3", "11.3", "13.9", "12.4"]],
  ["Brocolis", ["11.2", "12.5", "15.1", "13.6"]],
  ["Cebola Conserva", ["11.3", "12.1", "10.1", "11.5"]],
  ["Cenoura Cozida ou Crúa", ["12.1", "11.2", "11.2", "12.0"]],
  ["Champignon", ["14.1", "15.1", "10.2", "13.0"]],
  ["Chuchu", ["15.1", "18.1", "11.0", "14.0"]],
  ["Couve Flor", ["16.1", "17.1", "13.7", "14.2"]],
  ["Cuscuz", ["17.1", "10.1", "10.0", "11.0"]],
  ["Ervilha Torta", ["18.1", "13.3", "11.3", "12.5"]],
  ["Feijão Branco", ["10.1", "11.9", "10.8", "12.0"]],
  ["Grão de Bico", ["10.3", "10.3", "13.1", "12.2"]],
  ["Kani", ["12.1", "13.1", "16.2", "14.0"]],
  ["Legumes Conserva", ["17.1", "16.1", "17.1", "15.0"]],
  ["Mandioquinha", ["—", "—", "13.1", "13.2"]],
  ["Ovo de Codorna", ["10.1", "15.1", "10.2", "11.0"]],
  ["Palmito", ["15.1", "16.1", "15.1", "14.0"]],
  ["Pepino Conserva", ["17.1", "16.1", "16.3", "15.0"]],
  ["Picles", ["18.1", "17.1", "14.4", "15.2"]],
  ["Queijo", ["13.1", "12.1", "15.1", "13.0"]],
  ["Quiabo", ["14.1", "13.1", "10.1", "12.0"]],
  ["Repolho Roxo / Branco", ["15.1", "14.1", "10.2", "12.5"]],
  ["Rúcula", ["—", "—", "13.7", "12.0"]],
  ["Salada Maionese 1", ["16.1", "15.1", "11.0", "13.0"]],
  ["Salada Maionese 2", ["—", "—", "10.7", "11.5"]],
  ["Salada Trigo em grãos", ["13.1", "10.1", "13.2", "12.8"]],
  ["Salpicão", ["—", "—", "—", "—"]],
  ["Shimeji", ["10.1", "13.1", "13.5", "12.5"]],
  ["Tabule", ["11.9", "10.1", "14.1", "13.0"]],
  ["Tomate", ["13.1", "14.2", "13.2", "13.0"]],
  ["Vinagrete", ["13.2", "15.1", "15.0", "14.0"]],
  ["Fruta 1 ( Melancia )", ["10.1", "11.2", "11.0", "11.5"]],
  ["Fruta 2 ( Abacaxi )", ["11.2", "10.1", "10.3", "11.0"]],
  ["Fruta 3 ( — )", ["—", "13.3", "—", "—"]],
  ["Gelatina", ["10.1", "12.1", "14.5", "13.0"]],
  ["Mousse Chocolate", ["—", "—", "—", "—"]],
  ["Mousse Maracujá ou Limão", ["—", "—", "—", "—"]],
  ["Pudim", ["10.1", "12.1", "13.0", "12.5"]],
  ["Torta Holandesa", ["—", "—", "—", "—"]]
];

function montarBuffetFrioPreenchido(
  workbook: ExcelJS.Workbook,
  logoBase64?: string,
  nomeEmpresa?: string,
): void {
  const worksheet = workbook.addWorksheet('Buffet Frio');
  const empresaStr = (nomeEmpresa ?? '').trim() ? ` - ${nomeEmpresa!.trim().toUpperCase()}` : '';

  worksheet.views = [{ state: 'frozen', ySplit: 4 }];
  worksheet.pageSetup = {
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9, // A4
  };

  const navyHeaderColor = '1B365D';
  const whiteTextColor = 'FFFFFF';
  const lightGrayFill = 'F3F4F6';
  const headerGrayFill = 'E5E7EB';
  const zebraFill = 'F9FAFB';

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };

  worksheet.mergeCells('A1:E1');
  const cellA1 = worksheet.getCell('A1');
  cellA1.value = `BUFFET FRIO${empresaStr}`;
  cellA1.font = { name: 'Arial', size: 14, bold: true, color: { argb: whiteTextColor } };
  cellA1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
  cellA1.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells('A2:B2');
  worksheet.getCell('A2').value = 'CONTROLE TEMPERATURA';
  worksheet.getCell('A2').font = { name: 'Arial', size: 11, bold: true };
  worksheet.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.getCell('C2').value = 'Nutri In Ação';
  worksheet.getCell('C2').font = { name: 'Arial', size: 10, italic: true, bold: true };

  worksheet.mergeCells('D2:E2');
  worksheet.getCell('D2').value = 'ANO: 2026';
  worksheet.getCell('D2').font = { name: 'Arial', size: 10, bold: true };

  worksheet.mergeCells('A3:A4');
  const cellItem = worksheet.getCell('A3');
  cellItem.value = 'ALIMENTO / ITEM';
  cellItem.font = { name: 'Arial', size: 10, bold: true, color: { argb: whiteTextColor } };
  cellItem.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
  cellItem.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('B3:C3');
  worksheet.getCell('B3').value = 'Data: 16 / 10 / 2026';
  worksheet.getCell('B3').font = { name: 'Arial', size: 10, bold: true };
  worksheet.getCell('B3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerGrayFill } };
  worksheet.getCell('B3').alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('D3:E3');
  worksheet.getCell('D3').value = 'Data: 17 / 10 / 2026';
  worksheet.getCell('D3').font = { name: 'Arial', size: 10, bold: true };
  worksheet.getCell('D3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerGrayFill } };
  worksheet.getCell('D3').alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.getCell('B4').value = '11:00 hs';
  worksheet.getCell('C4').value = '18:00 hs';
  worksheet.getCell('D4').value = '11:00 hs';
  worksheet.getCell('E4').value = '18:00 hs';

  ['B', 'C', 'D', 'E'].forEach((col) => {
    const cell = worksheet.getCell(`${col}4`);
    cell.font = { name: 'Arial', size: 9, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGrayFill } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const startRow = 5;
  dataT2Preenchida.forEach(([item, valores], idx) => {
    const r = startRow + idx;
    worksheet.getRow(r).height = 17;

    const zebra = idx % 2 === 1
      ? { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } } as ExcelJS.Fill
      : undefined;

    const cellItem = worksheet.getCell(r, 1);
    cellItem.value = item;
    cellItem.font = { name: 'Arial', size: 9 };
    cellItem.border = borderThin;
    if (zebra) cellItem.fill = zebra;

    valores.forEach((val, colIdx) => {
      const cellVal = worksheet.getCell(r, colIdx + 2);
      if (val !== '') {
        cellVal.value = val;
      }
      cellVal.font = { name: 'Arial', size: 9 };
      cellVal.alignment = { horizontal: 'center', vertical: 'middle' };
      cellVal.border = borderThin;
      if (zebra) cellVal.fill = zebra;
    });
  });

  for (let r = 1; r <= 4; r++) {
    for (let c = 1; c <= 5; c++) {
      worksheet.getCell(r, c).border = borderThin;
    }
  }

  const fRow = startRow + dataT2Preenchida.length + 1;
  worksheet.mergeCells(`A${fRow}:C${fRow}`); worksheet.getCell(`A${fRow}`).value = 'Temperatura Ideal: 10ºC';
  worksheet.mergeCells(`D${fRow}:E${fRow}`); worksheet.getCell(`D${fRow}`).value = 'Máximo Exposição: 02 Horas';

  worksheet.mergeCells(`A${fRow + 1}:C${fRow + 1}`); worksheet.getCell(`A${fRow + 1}`).value = 'Validade: 10ºC a 21ºC';
  worksheet.mergeCells(`D${fRow + 1}:E${fRow + 1}`); worksheet.getCell(`D${fRow + 1}`).value = 'Máximo Exposição: 04 Horas';

  worksheet.mergeCells(`A${fRow + 2}:C${fRow + 2}`); worksheet.getCell(`A${fRow + 2}`).value = 'Validade Abaixo: 10ºC';
  worksheet.mergeCells(`D${fRow + 2}:E${fRow + 2}`); worksheet.getCell(`D${fRow + 2}`).value = 'Responsável Manhã/Noite: Marcia / Gerson';

  for (let r = fRow; r < fRow + 3; r++) {
    for (let c = 1; c <= 5; c++) {
      const cell = worksheet.getCell(r, c);
      cell.font = { name: 'Arial', size: 9, bold: true };
      cell.border = borderThin;
    }
  }

  worksheet.getColumn(1).width = 30;
  ['B', 'C', 'D', 'E'].forEach((col) => {
    worksheet.getColumn(col).width = 14;
  });

  if (logoBase64) inserirLogo(workbook, worksheet, logoBase64);
}

async function gerarControlePreenchida(
  logoBase64?: string,
  nomeEmpresa?: string,
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Controle Diário');
  const empresaStr = (nomeEmpresa ?? '').trim() ? ` - ${nomeEmpresa!.trim().toUpperCase()}` : '';

  worksheet.views = [{ state: 'frozen', ySplit: 4, showGridLines: true }];
  worksheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9, // A4
  };

  const navyHeaderColor = '1B365D';
  const whiteTextColor = 'FFFFFF';
  const lightGrayFill = 'F3F4F6';
  const headerGrayFill = 'E5E7EB';
  const zebraFill = 'F9FAFB';

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };

  // Título Principal (recebe o nome da empresa quando informado)
  worksheet.mergeCells('A1:N1');
  const row1 = worksheet.getRow(1);
  row1.height = 28;
  const cellA1 = worksheet.getCell('A1');
  cellA1.value = `CONTROLE DIÁRIO DE TEMPERATURAS${empresaStr}`;
  cellA1.font = { name: 'Arial', size: 14, bold: true, color: { argb: whiteTextColor } };
  cellA1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
  cellA1.alignment = { horizontal: 'center', vertical: 'middle' };

  // Linha de identificação da semana
  worksheet.mergeCells('A2:C2');
  worksheet.getCell('A2').value = `SEMANAL: ${nomeEmpresa ? nomeEmpresa.toUpperCase() : '___________________'}`;
  worksheet.getCell('A2').font = { name: 'Arial', size: 10, bold: true };

  worksheet.mergeCells('D2:I2');
  worksheet.getCell('D2').value = 'DATA DE INÍCIO DE SEMANA: 12 / 10 / 2026';
  worksheet.getCell('D2').font = { name: 'Arial', size: 10, bold: true };

  worksheet.mergeCells('J2:N2');
  worksheet.getCell('J2').value = 'DATA DE FIM DE SEMANA: 18 / 10 / 2026';
  worksheet.getCell('J2').font = { name: 'Arial', size: 10, bold: true };
  worksheet.getRow(2).height = 20;

  // Cabeçalho dos Dias (coluna A com FRATELLI + EQUIPAMENTOS em duas linhas)
  worksheet.mergeCells('A3:A4');
  const cellEq = worksheet.getCell('A3');
  cellEq.value = 'EQUIPAMENTOS';
  cellEq.font = { name: 'Arial', size: 10, bold: true };
  cellEq.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerGrayFill } };
  cellEq.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  const dias = ['SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO', 'DOMINGO'];
  let colIndex = 2;

  dias.forEach((dia) => {
    const colStart = colIndex;
    const colEnd = colIndex + 1;
    worksheet.mergeCells(3, colStart, 3, colEnd);

    const cellDia = worksheet.getCell(3, colStart);
    cellDia.value = dia;
    cellDia.font = { name: 'Arial', size: 10, bold: true, color: { argb: whiteTextColor } };
    cellDia.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
    cellDia.alignment = { horizontal: 'center', vertical: 'middle' };

    const cellM = worksheet.getCell(4, colStart);
    cellM.value = 'Manhã';
    cellM.font = { name: 'Arial', size: 9, bold: true };
    cellM.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGrayFill } };
    cellM.alignment = { horizontal: 'center', vertical: 'middle' };

    const cellN = worksheet.getCell(4, colEnd);
    cellN.value = 'Noite';
    cellN.font = { name: 'Arial', size: 9, bold: true };
    cellN.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGrayFill } };
    cellN.alignment = { horizontal: 'center', vertical: 'middle' };

    colIndex += 2;
  });

  worksheet.getRow(3).height = 20;
  worksheet.getRow(4).height = 18;

  // Matriz de Equipamentos Totalmente Preenchida
  const startRow = 5;
  dataT1Preenchida.forEach(([equipamento, valores], idx) => {
    const r = startRow + idx;
    const row = worksheet.getRow(r);
    row.height = 18;

    const zebra = idx % 2 === 1
      ? { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } } as ExcelJS.Fill
      : undefined;

    const cellEq = worksheet.getCell(r, 1);
    cellEq.value = equipamento;
    cellEq.font = { name: 'Arial', size: 9, bold: true };
    cellEq.border = borderThin;
    if (zebra) cellEq.fill = zebra;

    valores.forEach((val, colIdx) => {
      const cellVal = worksheet.getCell(r, colIdx + 2);
      if (val !== '') {
        cellVal.value = val;
      }
      cellVal.font = { name: 'Arial', size: 9 };
      cellVal.alignment = { horizontal: 'center', vertical: 'middle' };
      cellVal.border = borderThin;
      if (zebra) cellVal.fill = zebra;
    });
  });

  // Borda dos cabeçalhos
  for (let r = 3; r <= 4; r++) {
    for (let c = 1; c <= 14; c++) {
      worksheet.getCell(r, c).border = borderThin;
    }
  }

  // Rodapé de Temperaturas Ideais
  const footerRow1 = startRow + dataT1Preenchida.length + 1;
  worksheet.mergeCells(`A${footerRow1}:N${footerRow1}`);
  const cFooter1 = worksheet.getCell(`A${footerRow1}`);
  cFooter1.value = 'TEMPERATURA IDEAL DOS EQUIPAMENTOS';
  cFooter1.font = { name: 'Arial', size: 10, bold: true, color: { argb: whiteTextColor } };
  cFooter1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
  cFooter1.alignment = { horizontal: 'center', vertical: 'middle' };

  const footerRow2 = footerRow1 + 1;
  worksheet.mergeCells(`A${footerRow2}:C${footerRow2}`); worksheet.getCell(`A${footerRow2}`).value = 'Pista Fria e Geladeira de 0ºC a 5ºC';
  worksheet.mergeCells(`D${footerRow2}:F${footerRow2}`); worksheet.getCell(`D${footerRow2}`).value = 'Freezers de -12ºC a -18ºC';
  worksheet.mergeCells(`G${footerRow2}:J${footerRow2}`); worksheet.getCell(`G${footerRow2}`).value = 'Estufa quente cozinha Acima 60ºC';
  worksheet.mergeCells(`K${footerRow2}:N${footerRow2}`); worksheet.getCell(`K${footerRow2}`).value = 'Pista quente de 80ºC a 90ºC';

  for (let c = 1; c <= 14; c++) {
    const cell = worksheet.getCell(footerRow2, c);
    cell.font = { name: 'Arial', size: 8, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = borderThin;
  }

  const rNotes = footerRow2 + 2;
  worksheet.mergeCells(`A${rNotes}:N${rNotes}`);
  const cNotes = worksheet.getCell(`A${rNotes}`);
  cNotes.value = 'ATENÇÃO: A Temperatura dos equipamentos devem ser medidas e registradas no início da operação na parte da manhã e, novamente na parte da tarde/noite.';
  cNotes.font = { name: 'Arial', size: 9, italic: true };

  const rSig = rNotes + 2;
  worksheet.mergeCells(`A${rSig}:D${rSig}`); worksheet.getCell(`A${rSig}`).value = 'Funcionário Resp. Manhã: Marcia';
  worksheet.mergeCells(`E${rSig}:I${rSig}`); worksheet.getCell(`E${rSig}`).value = 'Funcionário Resp. Noite: Gerson';
  worksheet.mergeCells(`J${rSig}:N${rSig}`); worksheet.getCell(`J${rSig}`).value = 'Visto Do Gerente: OK';

  for (let c = 1; c <= 14; c++) {
    worksheet.getCell(rSig, c).font = { name: 'Arial', size: 9, bold: true };
  }

  worksheet.getColumn(1).width = 28;
  for (let c = 2; c <= 14; c++) {
    worksheet.getColumn(c).width = 9;
    // O exceljs omite colunas com largura 9 (trata como padrão interno);
    // o numFmt 'General' força a serialização explícita, igual ao arquivo
    // de referência (que tem <col width="9"> para B..N).
    worksheet.getColumn(c).style = { numFmt: 'General' };
  }

  if (logoBase64) inserirLogo(workbook, worksheet, logoBase64);

  // Segunda aba: Buffet Frio preenchido
  montarBuffetFrioPreenchido(workbook, logoBase64, nomeEmpresa);

  return workbook;
}

async function gerarBuffetFrioPreenchido(
  logoBase64?: string,
  nomeEmpresa?: string,
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  montarBuffetFrioPreenchido(workbook, logoBase64, nomeEmpresa);

  return workbook;
}

// =========================================================================
// EXPORTADORES: XLSX, CSV e PDF
// =========================================================================

export type FormatoPlanilha = 'xlsx' | 'csv' | 'pdf';

export async function gerarPlanilhaBuffer(params: GerarPlanilhaParams): Promise<Buffer> {
  const workbook = await montarWorkbook(params);
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

const FORMULA_INJECTION = /^[=+\-@\t\r]/;

/** Protege valores contra injeção de fórmula em CSV. */
function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  const escaped = FORMULA_INJECTION.test(str) ? `'${str}` : str;
  return /[;"\n\r]/.test(escaped) ? `"${escaped.replace(/"/g, '""')}"` : escaped;
}

export async function csvDeWorkbook(workbook: ExcelJS.Workbook): Promise<Buffer> {
  const multiSheet = workbook.worksheets.length > 1;
  const sections: string[] = [];

  workbook.eachSheet((ws) => {
    const lines: string[] = [];
    if (multiSheet) {
      lines.push(`=== ${ws.name} ===`);
    }
    for (let r = 1; r <= ws.rowCount; r++) {
      const values: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) {
        values.push(csvCell(ws.getCell(r, c).value));
      }
      lines.push(values.join(';'));
    }
    sections.push(lines.join('\n'));
  });

  // BOM UTF-8 para o Excel abrir acentos corretamente
  return Buffer.concat([Buffer.from('﻿', 'utf8'), Buffer.from(sections.join('\n\n'), 'utf8')]);
}

export async function gerarPlanilhaCsv(params: GerarPlanilhaParams): Promise<Buffer> {
  const workbook = await montarWorkbook(params);
  return csvDeWorkbook(workbook);
}

// ─────────────────────────────────────────────────────────────────────────
// PDF — grade fiel à planilha (mesclagens, cores, logo) em 1 página por aba
// ─────────────────────────────────────────────────────────────────────────

interface CelulaPdfEstilos {
  halign?: 'left' | 'center' | 'right';
  fontStyle?: 'normal' | 'bold' | 'italic' | 'bolditalic';
  textColor?: string;
  fillColor?: string;
}

interface CelulaPdf {
  content: string;
  colSpan?: number;
  rowSpan?: number;
  styles?: CelulaPdfEstilos;
}

interface LinhaPdf {
  celulas: (CelulaPdf | null)[]; // null = célula coberta por uma mesclagem
}

/** Converte 'FF1B365D' / '1B365D' em '#1B365D' (hex aceito pelo autotable). */
function argbParaHex(argb?: string): string | undefined {
  if (!argb) return undefined;
  const hex = argb.replace(/^FF/i, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return undefined;
  return `#${hex.toUpperCase()}`;
}

function refParaCelula(ref: string): { r: number; c: number } {
  const m = ref.match(/([A-Za-z]+)(\d+)/);
  if (!m) return { r: 1, c: 1 };
  let c = 0;
  for (const ch of m[1].toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return { r: Number(m[2]), c };
}

/**
 * Lê a aba como uma grade de células já preparada para o autotable:
 * mesclagens viram colSpan/rowSpan na célula-mestre, células cobertas são
 * omitidas e linhas/colunas totalmente vazias do fim são removidas.
 */
function montarGridPdf(ws: ExcelJS.Worksheet): { linhas: LinhaPdf[]; colunas: number } {
  const merges: string[] = ws.model?.merges ?? [];
  const span = new Map<string, { colSpan: number; rowSpan: number }>();
  const coberta = new Set<string>();

  merges.forEach((range) => {
    const [inicio, fim] = range.split(':');
    const ini = refParaCelula(inicio);
    const fi = refParaCelula(fim ?? inicio);
    const colSpan = fi.c - ini.c + 1;
    const rowSpan = fi.r - ini.r + 1;
    span.set(`${ini.r},${ini.c}`, { colSpan, rowSpan });
    for (let r = ini.r; r <= fi.r; r++) {
      for (let c = ini.c; c <= fi.c; c++) {
        if (r === ini.r && c === ini.c) continue;
        coberta.add(`${r},${c}`);
      }
    }
  });

  const estilosDe = (cell: ExcelJS.Cell, alinharEsquerda: boolean): CelulaPdfEstilos => {
    const font = cell.font ?? {};
    const fill = cell.fill as ExcelJS.Fill | undefined;
    const styles: CelulaPdfEstilos = {};
    if (font.bold && font.italic) styles.fontStyle = 'bolditalic';
    else if (font.bold) styles.fontStyle = 'bold';
    else if (font.italic) styles.fontStyle = 'italic';
    const corTexto = argbParaHex(font.color?.argb as string | undefined);
    if (corTexto) styles.textColor = corTexto;
    if (fill && fill.type === 'pattern' && fill.pattern === 'solid') {
      const corFundo = argbParaHex(fill.fgColor?.argb as string | undefined);
      if (corFundo) styles.fillColor = corFundo;
    }
    styles.halign = alinharEsquerda ? 'left' : 'center';
    return styles;
  };

  const colunas = ws.columnCount;
  const linhas: LinhaPdf[] = [];

  // A linha 1 (título) é desenhada fora da tabela, como faixa de título.
  for (let r = 2; r <= ws.rowCount; r++) {
    const celulas: (CelulaPdf | null)[] = [];
    for (let c = 1; c <= colunas; c++) {
      if (coberta.has(`${r},${c}`)) {
        celulas.push(null);
        continue;
      }
      const cell = ws.getCell(r, c);
      const s = span.get(`${r},${c}`);
      celulas.push({
        content: String(cell.text ?? '').replace(/\n/g, ' ').trim(),
        ...(s && s.colSpan > 1 ? { colSpan: s.colSpan } : {}),
        ...(s && s.rowSpan > 1 ? { rowSpan: s.rowSpan } : {}),
        styles: estilosDe(cell, c === 1 && !s),
      });
    }
    linhas.push({ celulas });
  }

  // Remove linhas totalmente vazias do fim
  while (linhas.length && linhas[linhas.length - 1].celulas.every((cl) => !cl || cl.content === '')) {
    linhas.pop();
  }

  // Remove colunas totalmente vazias do fim
  let colunasFinais = colunas;
  while (
    colunasFinais > 1 &&
    linhas.every((l) => {
      const cl = l.celulas[colunasFinais - 1];
      return !cl || cl.content === '';
    })
  ) {
    linhas.forEach((l) => l.celulas.pop());
    colunasFinais--;
  }

  return { linhas, colunas: colunasFinais };
}

/** Largura de cada coluna em mm, proporcional ao maior texto não mesclado. */
function largurasDasColunas(
  linhas: LinhaPdf[],
  colunas: number,
  fontSize: number,
  larguraUtil: number,
): number[] {
  const charMm = fontSize * 0.3528 * 0.52; // largura média de caractere em Helvetica
  const larguras: number[] = [];
  for (let c = 0; c < colunas; c++) {
    let maior = 0;
    for (const linha of linhas) {
      const cl = linha.celulas[c];
      if (!cl || cl.colSpan || cl.content === '') continue;
      maior = Math.max(maior, cl.content.length);
    }
    larguras.push(Math.min(Math.max(maior * charMm + 3, 10), 70));
  }
  // Encolhe proporcionalmente até caber na largura útil da página; se ainda
  // assim estourar (muitas colunas), repete sem o piso de 6 mm.
  const reduzirAte = (limite: number, minimo: number): number => {
    const total = larguras.reduce((a, b) => a + b, 0);
    if (total <= limite) return total;
    const fator = limite / total;
    for (let i = 0; i < larguras.length; i++) {
      larguras[i] = Math.max(minimo, larguras[i] * fator);
    }
    return larguras.reduce((a, b) => a + b, 0);
  };
  let total = reduzirAte(larguraUtil, 6);
  if (total > larguraUtil) total = reduzirAte(larguraUtil, 2.5);

  // A tabela ocupa exatamente a largura útil: cresce as colunas
  // proporcionalmente quando sobra espaço (sem isso o autotable registra
  // aviso de largura e deixa a tabela encostada à esquerda).
  if (total > 0 && total < larguraUtil) {
    const fator = larguraUtil / total;
    for (let i = 0; i < larguras.length; i++) {
      larguras[i] *= fator;
    }
  }
  return larguras;
}

/**
 * Devolve o data URL da primeira imagem (logo) do workbook, se houver.
 * O formato é detectado pelos bytes (magic numbers), não pela extensão,
 * e workbooks carregados de um xlsx (edição no app) trazem a mídia em
 * `buffer`, não em `base64` — os dois são aceitos.
 */
function obterLogoDataUrl(workbook: ExcelJS.Workbook): string | null {
  for (const ws of workbook.worksheets) {
    for (const img of ws.getImages()) {
      try {
        const media = workbook.getImage(Number(img.imageId)) as
          | { extension?: string; base64?: string; buffer?: Buffer }
          | undefined;
        let base64 = media?.base64;
        if (!base64 && media?.buffer) {
          base64 = media.buffer.toString('base64');
        }
        if (!base64) continue;
        const bytes = Buffer.from(base64, 'base64');
        let mime: 'jpeg' | 'png' | 'webp' | null = null;
        if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
          mime = 'jpeg';
        } else if (
          bytes.length > 8 &&
          bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
        ) {
          mime = 'png';
        } else if (
          bytes.length > 12 &&
          bytes.toString('latin1', 0, 4) === 'RIFF' &&
          bytes.toString('latin1', 8, 12) === 'WEBP'
        ) {
          mime = 'webp';
        }
        if (!mime) continue; // formato sem suporte no PDF — segue sem logo
        return `data:image/${mime};base64,${base64}`;
      } catch {
        // segue para a próxima imagem
      }
    }
  }
  return null;
}

/**
 * Renderiza o workbook em PDF: uma página por aba, com faixa de título
 * (nome da empresa incluído), logo no canto superior direito e grade fiel.
 */
export async function gerarPdfDeWorkbook(workbook: ExcelJS.Workbook): Promise<Buffer> {
  const { jsPDF } = await import('jspdf');
  const autoTableMod = await import('jspdf-autotable');
  const autoTable = (
    (autoTableMod as { default?: unknown }).default ??
    (autoTableMod as { autoTable?: unknown }).autoTable
  ) as (doc: unknown, options: Record<string, unknown>) => void;

  const abas = workbook.worksheets.map((ws) => ({ ws, grid: montarGridPdf(ws) }));
  const logoDataUrl = obterLogoDataUrl(workbook);
  // Abas largas (Controle Diário) ficam em paisagem; abas estreitas
  // (Buffet Frio) em retrato — cada aba na sua orientação natural.
  const orientacaoDaAba = (aba: { grid: { colunas: number } }) =>
    aba.grid.colunas > 5 ? 'landscape' : 'portrait';

  const render = (fontSize: number) => {
    const doc = new jsPDF({
      orientation: orientacaoDaAba(abas[0]),
      unit: 'mm',
      format: 'a4',
    });

    abas.forEach((aba, idx) => {
      if (idx > 0) doc.addPage('a4', orientacaoDaAba(aba));
      const { ws, grid } = aba;
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 10;
      const larguraUtil = pageWidth - margin * 2;
      const larguras = largurasDasColunas(grid.linhas, grid.colunas, fontSize, larguraUtil);

      // Faixa de título (azul-marinho, como na planilha) em toda a largura útil
      const faixaY = margin;
      const faixaAltura = 10;
      doc.setFillColor(27, 54, 93);
      doc.rect(margin, faixaY, larguraUtil, faixaAltura, 'F');

      // Logo à direita, dentro da faixa, sobre um fundo branco — assim
      // logos claros ou transparentes continuam visíveis.
      let espacoDoLogo = 0;
      if (logoDataUrl) {
        const logoW = 26;
        const logoH = 9;
        const logoX = pageWidth - margin - logoW;
        const logoY = faixaY + (faixaAltura - logoH) / 2;
        try {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(logoX - 1.5, logoY - 1.5, logoW + 3, logoH + 3, 1, 1, 'F');
          doc.addImage(
            logoDataUrl,
            logoDataUrl.includes('data:image/jpeg')
              ? 'JPEG'
              : logoDataUrl.includes('data:image/webp')
                ? 'WEBP'
                : 'PNG',
            logoX,
            logoY,
            logoW,
            logoH,
          );
          espacoDoLogo = logoW + 4;
        } catch {
          // logo inválida — segue sem ela
        }
      }

      const titulo = String(ws.getCell('A1').text ?? '').trim() || ws.name || '';
      if (titulo) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(255, 255, 255);
        // Centraliza o título na área restante (descontando o logo)
        doc.text(titulo, margin + (larguraUtil - espacoDoLogo) / 2, faixaY + faixaAltura / 2, {
          align: 'center',
          baseline: 'middle',
        });
        doc.setTextColor(0, 0, 0);
      }

      autoTable(doc, {
        startY: faixaY + faixaAltura + 3,
        head: [],
        body: grid.linhas.map((l) =>
          l.celulas
            .filter((cl): cl is CelulaPdf => cl !== null)
            .map((cl) => ({
              content: cl.content,
              ...(cl.colSpan ? { colSpan: cl.colSpan } : {}),
              ...(cl.rowSpan ? { rowSpan: cl.rowSpan } : {}),
              styles: cl.styles,
            })),
        ),
        theme: 'grid',
        margin: { left: margin, right: margin },
        styles: {
          fontSize,
          // Em fontes bem pequenas o preenchimento domina a altura — reduz
          // junto para o conteúdo caber em uma página por aba.
          cellPadding: fontSize < 5.5 ? 0.3 : 0.6,
          // Altura mínima acompanha a fonte para o encaixe em uma página funcionar
          minCellHeight: Math.max(2.8, fontSize * 0.3528 + 1.1),
          valign: 'middle',
          overflow: 'linebreak',
          lineColor: [0, 0, 0],
          lineWidth: 0.12,
        },
        columnStyles: larguras.reduce<Record<number, { cellWidth: number }>>((acc, w, i) => {
          acc[i] = { cellWidth: w };
          return acc;
        }, {}),
      });
    });

    return doc;
  };

  // Encolhe a fonte até cada aba caber em uma página (máximo de tentativas)
  let fontSize = 7;
  let doc = render(fontSize);
  for (let tentativa = 0; tentativa < 20 && doc.getNumberOfPages() > abas.length; tentativa++) {
    if (fontSize <= 4) break;
    fontSize -= 0.25;
    doc = render(fontSize);
  }

  // Garantia final: uma página por aba, nunca mais. Páginas excedentes
  // (sobra de conteúdo ou páginas em branco) são descartadas.
  while (doc.getNumberOfPages() > abas.length) {
    doc.deletePage(doc.getNumberOfPages());
  }

  const out = doc.output('arraybuffer');
  return Buffer.from(out);
}

export async function gerarPlanilhaPdf(params: GerarPlanilhaParams): Promise<Buffer> {
  const workbook = await montarWorkbook(params);
  return gerarPdfDeWorkbook(workbook);
}
