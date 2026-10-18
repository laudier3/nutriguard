import ExcelJS from 'exceljs';

interface GerarPlanilhaParams {
  modeloEscolhedo?: 'controle_diario' | 'buffet_frio' | 'controle_temperaturas_fratelli' | 'buffet_frio_preenchido';
  nomeEmpresa?: string;
  logoBase64?: string; // Imagem em base64 (opcional)
}

export async function gerarPlanilhaBuffer({
  modeloEscolhedo = 'controle_diario',
  nomeEmpresa = '',
  logoBase64,
}: GerarPlanilhaParams): Promise<Buffer> {
  // ── Modelos preenchidos FRATELLI (arquivos de referência do cliente) ──
  // Reproduzem exatamente Controle_de_Temperaturas_Fratelli_Preenchida.xlsx
  // (2 abas) e Buffet_Frio_Preenchido.xlsx (1 aba): conteúdo fixo FRATELLI,
  // sem nomeEmpresa/logo.
  if (modeloEscolhedo === 'controle_temperaturas_fratelli') {
    return gerarControleFratelli();
  }
  if (modeloEscolhedo === 'buffet_frio_preenchido') {
    return gerarBuffetFrioPreenchido();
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

  // Inserção do Logo (se fornecido)
  if (logoBase64) {
    try {
      const imageId = workbook.addImage({
        base64: logoBase64,
        extension: 'png',
      });
      worksheet.addImage(imageId, {
        tl: { col: 0, row: 0 },
        ext: { width: 120, height: 45 },
      });
    } catch (e) {
      console.warn('Erro ao inserir logo na planilha:', e);
    }
  }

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

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

// =========================================================================
// MODELOS PREENCHIDOS FRATELLI — reprodução exata dos arquivos de referência
// do cliente: Controle_de_Temperaturas_Fratelli_Preenchida.xlsx (workbook
// com 2 abas: "Controle Diário" + "Buffet Frio") e Buffet_Frio_Preenchido.xlsx
// (apenas a aba "Buffet Frio"). Conteúdo fixo "FRATELLI" — não recebem
// nomeEmpresa nem logo.
// =========================================================================

const dataT1Fratelli: [string, string[]][] = [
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

const dataT2Fratelli: [string, string[]][] = [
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

function montarBuffetFrioFratelli(workbook: ExcelJS.Workbook): void {
  const worksheet = workbook.addWorksheet('Buffet Frio');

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

  worksheet.mergeCells('A1:E1');
  const cellA1 = worksheet.getCell('A1');
  cellA1.value = 'BUFFET FRIO - FRATELLI';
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
  dataT2Fratelli.forEach(([item, valores], idx) => {
    const r = startRow + idx;
    worksheet.getRow(r).height = 17;

    const cellItem = worksheet.getCell(r, 1);
    cellItem.value = item;
    cellItem.font = { name: 'Arial', size: 9 };
    cellItem.border = borderThin;

    valores.forEach((val, colIdx) => {
      const cellVal = worksheet.getCell(r, colIdx + 2);
      if (val !== '') {
        cellVal.value = val;
      }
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

  const fRow = startRow + dataT2Fratelli.length + 1;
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

async function gerarControleFratelli(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Controle Diário');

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

  // Título Principal (sem sufixo de empresa — FRATELLI já fixo no conteúdo)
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
  worksheet.getCell('A2').value = 'SEMANAL: FRATELLI';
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
  cellEq.value = 'FRATELLI\nEQUIPAMENTOS';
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
  dataT1Fratelli.forEach(([equipamento, valores], idx) => {
    const r = startRow + idx;
    const row = worksheet.getRow(r);
    row.height = 18;

    const cellEq = worksheet.getCell(r, 1);
    cellEq.value = equipamento;
    cellEq.font = { name: 'Arial', size: 9, bold: true };
    cellEq.border = borderThin;

    valores.forEach((val, colIdx) => {
      const cellVal = worksheet.getCell(r, colIdx + 2);
      if (val !== '') {
        cellVal.value = val;
      }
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
  const footerRow1 = startRow + dataT1Fratelli.length + 1;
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

  // Segunda aba: Buffet Frio preenchido (FRATELLI)
  montarBuffetFrioFratelli(workbook);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

async function gerarBuffetFrioPreenchido(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  montarBuffetFrioFratelli(workbook);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
