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

async function montarWorkbook({
  modeloEscolhedo = 'controle_diario',
  nomeEmpresa = '',
  logoBase64,
}: GerarPlanilhaParams): Promise<ExcelJS.Workbook> {
  // ── Modelos preenchidos (reprodução dos arquivos de referência do cliente) ──
  // Conteúdo fixo, sem nomeEmpresa; a logo é aplicada no canto superior direito.
  if (modeloEscolhedo === 'controle_temperaturas_preenchida') {
    return gerarControlePreenchida(logoBase64);
  }
  if (modeloEscolhedo === 'buffet_frio_preenchido') {
    return gerarBuffetFrioPreenchido(logoBase64);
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

    let startRow = 5;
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

    let startRow = 5;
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

function montarBuffetFrioPreenchido(workbook: ExcelJS.Workbook, logoBase64?: string): void {
  const worksheet = workbook.addWorksheet('Buffet Frio');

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
  cellA1.value = 'BUFFET FRIO';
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

  let startRow = 5;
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

async function gerarControlePreenchida(logoBase64?: string): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Controle Diário');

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

  // Título Principal (sem sufixo de empresa — conteúdo fixo da referência)
  worksheet.mergeCells('A1:N1');
  const row1 = worksheet.getRow(1);
  row1.height = 28;
  const cellA1 = worksheet.getCell('A1');
  cellA1.value = 'CONTROLE DIÁRIO DE TEMPERATURAS';
  cellA1.font = { name: 'Arial', size: 14, bold: true, color: { argb: whiteTextColor } };
  cellA1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navyHeaderColor } };
  cellA1.alignment = { horizontal: 'center', vertical: 'middle' };

  // Linha de identificação da semana
  worksheet.mergeCells('A2:C2');
  worksheet.getCell('A2').value = 'SEMANAL: ___________________';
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
  let startRow = 5;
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
  montarBuffetFrioPreenchido(workbook, logoBase64);

  return workbook;
}

async function gerarBuffetFrioPreenchido(logoBase64?: string): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  montarBuffetFrioPreenchido(workbook, logoBase64);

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

export async function gerarPlanilhaCsv(params: GerarPlanilhaParams): Promise<Buffer> {
  const workbook = await montarWorkbook(params);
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

export async function gerarPlanilhaPdf(params: GerarPlanilhaParams): Promise<Buffer> {
  const workbook = await montarWorkbook(params);
  const { jsPDF } = await import('jspdf');
  const autoTableMod = await import('jspdf-autotable');
  const autoTable = (
    (autoTableMod as { default?: unknown }).default ??
    (autoTableMod as { autoTable?: unknown }).autoTable
  ) as (doc: unknown, options: Record<string, unknown>) => void;

  const widest = Math.max(...workbook.worksheets.map((ws) => ws.columnCount));
  const doc = new jsPDF({ orientation: widest > 8 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;
  const fontSize = widest > 8 ? 6.5 : 8;

  workbook.eachSheet((ws, idx) => {
    if (idx > 0) doc.addPage();

    // Título (A1) acima da tabela
    const title = String(ws.getCell('A1').text ?? '').trim();
    let startY = margin;
    if (title) {
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text(title, pageWidth / 2, startY, { align: 'center' });
      startY = margin + 8;
    }

    // Grade completa (linhas 2+ — a linha 1 já aparece como título)
    const cols = ws.columnCount;
    const head: string[] = Array(cols).fill('');
    const body: string[][] = [];
    for (let r = 2; r <= ws.rowCount; r++) {
      const line: string[] = [];
      for (let c = 1; c <= cols; c++) {
        line.push(String(ws.getCell(r, c).text ?? '').replace(/\n/g, ' '));
      }
      body.push(line);
    }

    // Remove linhas e colunas totalmente vazias do fim
    while (body.length && body[body.length - 1].every((v) => v === '')) body.pop();
    while (cols > 1 && head.every(() => true) && body.every((row) => row[cols - 1] === '') && head[cols - 1] === '') {
      head.pop();
      body.forEach((row) => row.pop());
    }

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: { fontSize, cellPadding: 1.2, overflow: 'linebreak' },
      headStyles: { fillColor: [27, 54, 93] },
    });
  });

  const out = doc.output('arraybuffer');
  return Buffer.from(out);
}
