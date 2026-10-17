import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.drawing.image import Image

def gerar_planilha_modelo(modelo_escolhido="controle_diario", nome_empresa="", logo_path=None, arquivo_saida=None):
    """
    Gera planilhas no formato padrão de referência com suporte a nome de empresa opcional,
    logótipo e escolha de diferentes modelos de planilha.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.views.sheetView[0].showGridLines = True

    # Estilos Visuais Padrão
    navy_header = "1B365D"
    white_text = "FFFFFF"
    thin_side = Side(border_style="thin", color="000000")
    border_all = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    # Trata nome da empresa opcional
    empresa_str = f" - {nome_empresa.strip().upper()}" if nome_empresa and nome_empresa.strip() else ""

    # Inserção opcional do Logótipo
    if logo_path:
        try:
            img = Image(logo_path)
            img.width = 120
            img.height = 45
            ws.add_image(img, "A1")
        except Exception as e:
            print(f"Aviso ao carregar logo: {e}")

    # =========================================================================
    # MODELO 1: CONTROLE DIÁRIO DE TEMPERATURAS (REFERÊNCIA PADRÃO)
    # =========================================================================
    if modelo_escolhido == "controle_diario":
        ws.title = "Controle Diário"

        # Cabeçalho Principal
        ws.merge_cells("A1:N1")
        ws["A1"] = f"CONTROLE DIÁRIO DE TEMPERATURAS{empresa_str}"
        ws["A1"].font = Font(name="Arial", size=14, bold=True, color=white_text)
        ws["A1"].fill = PatternFill(start_color=navy_header, end_color=navy_header, fill_type="solid")
        ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
        ws.row_dimensions[1].height = 28

        # Informações da Semana
        ws.merge_cells("A2:C2")
        ws["A2"] = f"SEMANAL: {nome_empresa.upper() if nome_empresa else '___________________'}"
        ws["A2"].font = Font(name="Arial", size=10, bold=True)
        ws["A2"].alignment = Alignment(horizontal="left", vertical="center")

        ws.merge_cells("D2:I2")
        ws["D2"] = "DATA DE INÍCIO DE SEMANA: ____/____/________"
        ws["D2"].font = Font(name="Arial", size=10, bold=True)
        ws["D2"].alignment = Alignment(horizontal="left", vertical="center")

        ws.merge_cells("J2:N2")
        ws["J2"] = "DATA DE FIM DE SEMANA: ____/____/________"
        ws["J2"].font = Font(name="Arial", size=10, bold=True)
        ws["J2"].alignment = Alignment(horizontal="left", vertical="center")
        ws.row_dimensions[2].height = 20

        # Cabeçalho das Colunas
        ws.merge_cells("A3:A4")
        ws["A3"] = "EQUIPAMENTOS"
        ws["A3"].font = Font(name="Arial", size=10, bold=True)
        ws["A3"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws["A3"].fill = PatternFill(start_color="E5E7EB", end_color="E5E7EB", fill_type="solid")

        dias = ["SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO", "DOMINGO"]
        col_idx = 2
        for dia in dias:
            col1 = get_column_letter(col_idx)
            col2 = get_column_letter(col_idx + 1)
            ws.merge_cells(f"{col1}3:{col2}3")
            ws[f"{col1}3"] = dia
            ws[f"{col1}3"].font = Font(name="Arial", size=10, bold=True, color=white_text)
            ws[f"{col1}3"].fill = PatternFill(start_color=navy_header, end_color=navy_header, fill_type="solid")
            ws[f"{col1}3"].alignment = Alignment(horizontal="center", vertical="center")

            ws[f"{col1}4"] = "Manhã"
            ws[f"{col2}4"] = "Noite"
            for c in [col1, col2]:
                ws[f"{c}4"].font = Font(name="Arial", size=9, bold=True)
                ws[f"{c}4"].fill = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid")
                ws[f"{c}4"].alignment = Alignment(horizontal="center", vertical="center")
            col_idx += 2

        ws.row_dimensions[3].height = 20
        ws.row_dimensions[4].height = 18

        # Lista Padrão de Equipamentos com Medições Preenchidas
        data_t1 = [
            ("Camera congelada", ["-15ºc", "-16ºc", "-13ºc", "-15ºc", "-16ºc", "-15.2ºc", "-16ºc", "-13ºc", "-15ºc", "-16ºc", "-17ºc", "-16ºc", "", ""]),
            ("Camera resfriada", ["14.1", "15.0", "14.0", "14.2", "13.7", "12.1", "13.5", "13.1", "14.6", "13.0", "-14.0", "", "", ""]),
            ("Balcão 1 - Carne", ["3.3", "3.7", "3.0", "3.6", "3.5", "3.3", "3.0", "8.3", "3.1", "8.3", "3.6", "", "", ""]),
            ("Balcão 1 - Cozinha", ["3.6", "3.3", "3.7", "3.4", "3.3", "3.5", "3.6", "3.5", "3.0", "3.2", "3.5", "", "", ""]),
            ("Freezer 1 - Cozinha", ["-15ºc", "-14ºc", "-15ºc", "-12ºc", "-15ºc", "-16ºc", "-17ºc", "-17ºc", "-18ºc", "-17ºc", "-16.5ºc", "", "", ""]),
            ("Freezer 2 - Cozinha", ["-16ºc", "-15ºc", "-16ºc", "-12ºc", "-14ºc", "-13ºc", "-16ºc", "-15ºc", "-16ºc", "-15ºc", "-14.0ºc", "", "", ""]),
            ("Balcão 2 - Cozinha", ["3.3", "3.1", "3.5", "3.6", "3.3", "3.3", "3.0", "3.1", "3.5", "3.3", "3.1", "", "", ""]),
            ("Balcão 3 - Cozinha", ["4.2", "4.1", "4.4", "4.7", "4.5", "4.1", "4.4", "4.1", "4.4", "4.1", "4.4", "", "", ""]),
            ("Balcão 4 - Cozinha", ["3.3", "3.5", "3.7", "3.6", "3.3", "3.2", "3.5", "3.5", "3.6", "3.5", "3.6", "", "", ""]),
            ("Geladeira doces - Cozinha", ["4.2", "4.1", "4.7", "4.4", "4.1", "4.6", "4.1", "4.1", "4.1", "4.1", "4.0", "", "", ""]),
            ("Estufa Quente - Cozinha", ["82ºc", "81ºc", "81ºc", "87ºc", "86ºc", "87ºc", "81ºc", "80ºc", "80ºc", "81ºc", "84ºc", "", "", ""]),
            ("Balcão - Pizza", ["3.5", "3.4", "3.6", "3.7", "3.3", "3.3", "3.1", "3.3", "3.1", "3.3", "3.0", "", "", ""]),
            ("Pista Fria - Pizza", ["4.2", "-4.2", "-4.4", "4.4", "4.1", "9.1", "-4.4", "-4.1", "-4.4", "-4.2", "-4.4", "", "", ""]),
            ("Balcão - Churrasco", ["3.5", "8.3", "3.6", "3.0", "3.2", "3.3", "3.6", "3.3", "3.6", "8.3", "3.6", "", "", ""]),
            ("Balcão - Copa", ["3.3", "3.2", "3.0", "3.6", "3.3", "3.5", "3.0", "3.2", "3.1", "3.9", "3.7", "", "", ""]),
            ("Freezer - Copa", ["-12ºc", "-13ºc", "-17ºc", "-15ºc", "-15ºc", "-16ºc", "-15ºc", "-16ºc", "-17ºc", "-16ºc", "-17ºc", "", "", ""]),
            ("Geladeira 1 - Copa", ["8.3", "3.5", "3.4", "3.4", "3.7", "3.8", "3.1", "3.6", "3.5", "3.4", "3.0", "", "", ""]),
            ("Geladeira 2 - Copa", ["3.5", "3.5", "3.4", "3.6", "3.7", "3.8", "3.1", "3.3", "3.2", "8.1", "3.6", "", "", ""]),
            ("Pista Fria - Sobremesa", ["-4.8", "-4.2", "-4.4", "-3.0", "-3.1", "-3.2", "-3.7", "-3.6", "-3.5", "-3.6", "-3.5", "", "", ""]),
            ("Pista Fria - Refrigerante", ["4.2", "-4.1", "4.6", "-4.4", "4.1", "-4.2", "-4.4", "-4.1", "-4.0", "-4.5", "-4.6", "", "", ""]),
            ("Pista Fria - Salada", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "", "", ""]),
            ("Pista Quente - Buffet", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "", "", ""])
        ]

        start_row = 5
        for i, (eq, vals) in enumerate(data_t1):
            r = start_row + i
            ws.cell(row=r, column=1, value=eq).font = Font(name="Arial", size=9, bold=True)
            ws.cell(row=r, column=1).alignment = Alignment(horizontal="left", vertical="center")
            ws.row_dimensions[r].height = 18
            ws.cell(row=r, column=1).border = border_all

            for c_idx, val in enumerate(vals):
                cell = ws.cell(row=r, column=c_idx + 2, value=val)
                cell.font = Font(name="Arial", size=9)
                cell.alignment = Alignment(horizontal="center", vertical="center")
                cell.border = border_all

        for r in range(3, 5):
            for c in range(1, 15):
                ws.cell(row=r, column=c).border = border_all

        # Rodapé de Temperaturas Ideais e Avisos
        footer_row_1 = start_row + len(data_t1) + 1
        ws.merge_cells(f"A{footer_row_1}:N{footer_row_1}")
        ws[f"A{footer_row_1}"] = "TEMPERATURA IDEAL DOS EQUIPAMENTOS"
        ws[f"A{footer_row_1}"].font = Font(name="Arial", size=10, bold=True, color=white_text)
        ws[f"A{footer_row_1}"].fill = PatternFill(start_color=navy_header, end_color=navy_header, fill_type="solid")
        ws[f"A{footer_row_1}"].alignment = Alignment(horizontal="center", vertical="center")

        footer_row_2 = footer_row_1 + 1
        temp_info = ["Pista Fria e Geladeira de 0ºC a 5ºC", "Freezers de -12ºC a -18ºC", "Estufa quente cozinha Acima 60ºC", "Pista quente de 80ºC a 90ºC"]
        ws.merge_cells(f"A{footer_row_2}:C{footer_row_2}"); ws[f"A{footer_row_2}"] = temp_info[0]
        ws.merge_cells(f"D{footer_row_2}:F{footer_row_2}"); ws[f"D{footer_row_2}"] = temp_info[1]
        ws.merge_cells(f"G{footer_row_2}:J{footer_row_2}"); ws[f"G{footer_row_2}"] = temp_info[2]
        ws.merge_cells(f"K{footer_row_2}:N{footer_row_2}"); ws[f"K{footer_row_2}"] = temp_info[3]

        for c in range(1, 15):
            ws.cell(row=footer_row_2, column=c).font = Font(name="Arial", size=8, bold=True)
            ws.cell(row=footer_row_2, column=c).alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            ws.cell(row=footer_row_2, column=c).border = border_all

        r_notes = footer_row_2 + 2
        ws.merge_cells(f"A{r_notes}:N{r_notes}")
        ws[f"A{r_notes}"] = "ATENÇÃO: A Temperatura dos equipamentos devem ser medidas e registradas no início da operação na parte da manhã e, novamente na parte da tarde/noite."
        ws[f"A{r_notes}"].font = Font(name="Arial", size=9, italic=True)

        r_sig = r_notes + 2
        ws.merge_cells(f"A{r_sig}:D{r_sig}"); ws[f"A{r_sig}"] = "Funcionário Resp. Manhã: _______________"
        ws.merge_cells(f"E{r_sig}:I{r_sig}"); ws[f"E{r_sig}"] = "Funcionário Resp. Noite: _______________"
        ws.merge_cells(f"J{r_sig}:N{r_sig}"); ws[f"J{r_sig}"] = "Visto Do Gerente: _______________"

        for c in range(1, 15):
            ws.cell(row=r_sig, column=c).font = Font(name="Arial", size=9, bold=True)

        ws.column_dimensions["A"].width = 28
        for c in range(2, 15):
            ws.column_dimensions[get_column_letter(c)].width = 9

    # =========================================================================
    # MODELO 2: BUFFET FRIO (REFERÊNCIA PADRÃO)
    # =========================================================================
    elif modelo_escolhido == "buffet_frio":
        ws.title = "Buffet Frio"

        ws.merge_cells("A1:E1")
        ws["A1"] = f"BUFFET FRIO{empresa_str}"
        ws["A1"].font = Font(name="Arial", size=14, bold=True, color=white_text)
        ws["A1"].fill = PatternFill(start_color=navy_header, end_color=navy_header, fill_type="solid")
        ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
        ws.row_dimensions[1].height = 28

        ws.merge_cells("A2:B2")
        ws["A2"] = "CONTROLE TEMPERATURA"
        ws["A2"].font = Font(name="Arial", size=11, bold=True)
        ws["A2"].alignment = Alignment(horizontal="center", vertical="center")

        ws["C2"] = "Nutri In Ação"
        ws["C2"].font = Font(name="Arial", size=10, italic=True, bold=True)
        ws["C2"].alignment = Alignment(horizontal="center", vertical="center")

        ws.merge_cells("D2:E2")
        ws["D2"] = "ANO: 2026"
        ws["D2"].font = Font(name="Arial", size=10, bold=True)
        ws["D2"].alignment = Alignment(horizontal="center", vertical="center")

        ws.merge_cells("A3:A4")
        ws["A3"] = "ALIMENTO / ITEM"
        ws["A3"].font = Font(name="Arial", size=10, bold=True, color=white_text)
        ws["A3"].fill = PatternFill(start_color=navy_header, end_color=navy_header, fill_type="solid")
        ws["A3"].alignment = Alignment(horizontal="center", vertical="center")

        ws.merge_cells("B3:C3")
        ws["B3"] = "Data: ____/____/2026"
        ws["B3"].font = Font(name="Arial", size=10, bold=True)
        ws["B3"].fill = PatternFill(start_color="E5E7EB", end_color="E5E7EB", fill_type="solid")
        ws["B3"].alignment = Alignment(horizontal="center", vertical="center")

        ws.merge_cells("D3:E3")
        ws["D3"] = "Data: ____/____/2026"
        ws["D3"].font = Font(name="Arial", size=10, bold=True)
        ws["D3"].fill = PatternFill(start_color="E5E7EB", end_color="E5E7EB", fill_type="solid")
        ws["D3"].alignment = Alignment(horizontal="center", vertical="center")

        ws["B4"] = "11:00 hs"; ws["C4"] = "18:00 hs"; ws["D4"] = "11:00 hs"; ws["E4"] = "18:00 hs"

        for col in ["B", "C", "D", "E"]:
            ws[f"{col}4"].font = Font(name="Arial", size=9, bold=True)
            ws[f"{col}4"].fill = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid")
            ws[f"{col}4"].alignment = Alignment(horizontal="center", vertical="center")

        data_t2 = [
            ("Abóbora", ["11.1", "10.1", "15.0", ""]),
            ("Abobrinha", ["—", "—", "—", ""]),
            ("Alface americana", ["12.1", "13.1", "13.4", ""]),
            ("Alface crespa", ["—", "—", "10.1", ""]),
            ("Arroz Negro", ["—", "—", "—", ""]),
            ("Aspargo", ["15.1", "16.1", "13.0", ""]),
            ("Azeitona Preta", ["16.1", "15.1", "10.5", ""]),
            ("Azeitona Verde", ["17.1", "18.1", "11.0", ""]),
            ("Batata Doce", ["10.1", "12.4", "13.7", ""]),
            ("Batata em Conserva", ["10.1", "11.1", "14.0", ""]),
            ("Berinjela", ["10.2", "11.9", "15.0", ""]),
            ("Beterraba", ["10.3", "11.3", "13.9", ""]),
            ("Brocolis", ["11.2", "12.5", "15.1", ""]),
            ("Cebola Conserva", ["11.3", "12.1", "10.1", ""]),
            ("Cenoura Cozida ou Crúa", ["12.1", "11.2", "11.2", ""]),
            ("Champignon", ["14.1", "15.1", "10.2", ""]),
            ("Chuchu", ["15.1", "18.1", "11.0", ""]),
            ("Couve Flor", ["16.1", "17.1", "13.7", ""]),
            ("Cuscuz", ["17.1", "10.1", "10.0", ""]),
            ("Ervilha Torta", ["18.1", "13.3", "11.3", ""]),
            ("Feijão Branco", ["10.1", "11.9", "10.8", ""]),
            ("Grão de Bico", ["10.3", "10.3", "13.1", ""]),
            ("Kani", ["12.1", "13.1", "16.2", ""]),
            ("Legumes Conserva", ["17.1", "16.1", "17.1", ""]),
            ("Mandioquinha", ["—", "—", "13.1", ""]),
            ("Ovo de Codorna", ["10.1", "15.1", "10.2", ""]),
            ("Palmito", ["15.1", "16.1", "15.1", ""]),
            ("Pepino Conserva", ["17.1", "16.1", "16.3", ""]),
            ("Picles", ["18.1", "17.1", "14.4", ""]),
            ("Queijo", ["13.1", "12.1", "15.1", ""]),
            ("Quiabo", ["14.1", "13.1", "10.1", ""]),
            ("Repolho Roxo / Branco", ["15.1", "14.1", "10.2", ""]),
            ("Rúcula", ["—", "—", "13.7", ""]),
            ("Salada Maionese 1", ["16.1", "15.1", "11.0", ""]),
            ("Salada Maionese 2", ["—", "—", "10.7", ""]),
            ("Salada Trigo em grãos", ["13.1", "10.1", "13.2", ""]),
            ("Salpicão", ["—", "—", "—", ""]),
            ("Shimeji", ["10.1", "13.1", "13.5", ""]),
            ("Tabule", ["11.9", "10.1", "14.1", ""]),
            ("Tomate", ["13.1", "14.2", "13.2", ""]),
            ("Vinagrete", ["13.2", "15.1", "15.0", ""]),
            ("Fruta 1 ( Melancia )", ["10.1", "11.2", "11.0", ""]),
            ("Fruta 2 ( Abacaxi )", ["11.2", "10.1", "10.3", ""]),
            ("Fruta 3 ( — )", ["—", "13.3", "—", ""]),
            ("Gelatina", ["10.1", "12.1", "14.5", ""]),
            ("Mousse Chocolate", ["—", "—", "—", ""]),
            ("Mousse Maracujá ou Limão", ["—", "—", "—", ""]),
            ("Pudim", ["10.1", "12.1", "13.0", ""]),
            ("Torta Holandesa", ["—", "—", "—", ""])
        ]

        start_row_2 = 5
        for i, (item, vals) in enumerate(data_t2):
            r = start_row_2 + i
            ws.cell(row=r, column=1, value=item).font = Font(name="Arial", size=9)
            ws.cell(row=r, column=1).alignment = Alignment(horizontal="left", vertical="center")
            ws.row_dimensions[r].height = 17
            ws.cell(row=r, column=1).border = border_all

            for c_idx, val in enumerate(vals):
                cell = ws.cell(row=r, column=c_idx + 2, value=val)
                cell.font = Font(name="Arial", size=9)
                cell.alignment = Alignment(horizontal="center", vertical="center")
                cell.border = border_all

        for r in range(1, 5):
            for c in range(1, 6):
                ws.cell(row=r, column=c).border = border_all

        f_row = start_row_2 + len(data_t2) + 1
        ws.merge_cells(f"A{f_row}:C{f_row}"); ws[f"A{f_row}"] = "Temperatura Ideal: 10ºC"
        ws.merge_cells(f"D{f_row}:E{f_row}"); ws[f"D{f_row}"] = "Máximo Exposição: 02 Horas"

        ws.merge_cells(f"A{f_row+1}:C{f_row+1}"); ws[f"A{f_row+1}"] = "Validade: 10ºC a 21ºC"
        ws.merge_cells(f"D{f_row+1}:E{f_row+1}"); ws[f"D{f_row+1}"] = "Máximo Exposição: 04 Horas"

        ws.merge_cells(f"A{f_row+2}:C{f_row+2}"); ws[f"A{f_row+2}"] = "Validade Abaixo: 10ºC"
        ws.merge_cells(f"D{f_row+2}:E{f_row+2}"); ws[f"D{f_row+2}"] = "Responsável Manhã/Noite: _______________"

        for r in range(f_row, f_row + 3):
            for c in range(1, 6):
                cell = ws.cell(row=r, column=c)
                cell.font = Font(name="Arial", size=9, bold=True)
                cell.border = border_all
                cell.alignment = Alignment(horizontal="left", vertical="center")

        ws.column_dimensions["A"].width = 30
        for col_letter in ["B", "C", "D", "E"]:
            ws.column_dimensions[col_letter].width = 14

    out_name = arquivo_saida or f"{modelo_escolhido}.xlsx"
    wb.save(out_name)
    return out_name
