"""Modelos de planilha registrados no gerador.

Cada modelo é um construtor ``(contexto: ContextoModelo) -> None`` que desenha
uma planilha inteira no ``ws`` do contexto. Layout, formatação, textos de
rodapé e listas de equipamentos/itens seguem a referência exata das planilhas
padrão do sistema.

Medições: um construtor só preenche células de medição com valores vindos do
contexto — a amostra de demonstração (``demo=True``, arquivo marcado com a
faixa "SIMULAÇÃO") ou dados reais fornecidos pelo chamador (``dados_medicoes``).
Nenhum valor é inventado aqui.

Para adicionar um modelo novo, escreva um construtor e registre-o com
``registrar_modelo("nome", construtor)`` — ele passa a ser aceito em
``modelo_escolhido`` e a aparecer em ``listar_modelos()``.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Dict, List, Mapping, Optional, Sequence

from openpyxl.drawing.image import Image as ImagemPlanilha
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from .dados_demo import (
    BUFFET_FRIO_DEMO,
    BUFFET_FRIO_ITENS,
    CONTROLE_DIARIO_DEMO,
    CONTROLE_DIARIO_EQUIPAMENTOS,
)
from .estilos import (
    ALINHAR_CENTRO,
    ALINHAR_CENTRO_QUEBRA,
    ALINHAR_ESQUERDA,
    BORDER_ALL,
    FONTE_DADO,
    FONTE_DADO_NEGRITO,
    FONTE_NOTA,
    FONTE_RODAPE,
    FONTE_ROTULO,
    FONTE_TITULO,
    HEADER_CINZA,
    NAVY_HEADER,
    SUBHEADER_CINZA,
    WHITE_TEXT,
    aplicar_banner_simulacao,
    fill_cinza,
    fill_navy,
)


@dataclass
class ContextoModelo:
    """Tudo o que um construtor de modelo precisa para desenhar a planilha."""

    ws: Worksheet
    nome_empresa: str
    empresa_sufixo: str  # ex.: " - MINHA EMPRESA" (vazio quando sem empresa)
    logo: Optional[ImagemPlanilha]
    ano: int
    subtitulo: str
    demo: bool
    dados: Optional[Mapping[str, Sequence[str]]]
    offset: int = 0  # 1 quando demo: a linha 1 é a faixa de SIMULAÇÃO


ConstrutorModelo = Callable[[ContextoModelo], None]

MODELOS: Dict[str, ConstrutorModelo] = {}


def registrar_modelo(nome: str, construtor: ConstrutorModelo) -> None:
    """Registra (ou substitui) um construtor de modelo pelo nome escolhido."""
    MODELOS[nome] = construtor


def listar_modelos() -> List[str]:
    return sorted(MODELOS.keys())


def _preencher_medicoes(
    ws: Worksheet,
    linha: int,
    n_colunas: int,
    valores: Sequence[str],
) -> None:
    """Estiliza as células de medição da linha e grava apenas valores reais.

    Células sem valor ficam em branco (com borda), prontas para preenchimento
    manual — o gerador nunca inventa medições.
    """
    for c_idx in range(n_colunas):
        celula = ws.cell(row=linha, column=c_idx + 2)
        celula.font = FONTE_DADO
        celula.alignment = ALINHAR_CENTRO
        celula.border = BORDER_ALL
        if c_idx < len(valores) and valores[c_idx] not in (None, ""):
            celula.value = valores[c_idx]


# =========================================================================
# MODELO 1: CONTROLE DIÁRIO DE TEMPERATURAS (REFERÊNCIA PADRÃO)
# =========================================================================
def _controle_diario(ctx: ContextoModelo) -> None:
    ws = ctx.ws
    o = ctx.offset
    ws.title = "Controle Diário"
    if o:
        aplicar_banner_simulacao(ws, colunas=14)

    # Cabeçalho Principal
    ws.merge_cells(f"A{1+o}:N{1+o}")
    ws[f"A{1+o}"] = f"CONTROLE DIÁRIO DE TEMPERATURAS{ctx.empresa_sufixo}"
    ws[f"A{1+o}"].font = FONTE_TITULO
    ws[f"A{1+o}"].fill = fill_navy()
    ws[f"A{1+o}"].alignment = ALINHAR_CENTRO
    ws.row_dimensions[1+o].height = 28

    # Informações da Semana
    ws.merge_cells(f"A{2+o}:C{2+o}")
    ws[f"A{2+o}"] = f"SEMANAL: {ctx.nome_empresa.upper() if ctx.nome_empresa else '___________________'}"
    ws[f"A{2+o}"].font = FONTE_ROTULO
    ws[f"A{2+o}"].alignment = ALINHAR_ESQUERDA

    ws.merge_cells(f"D{2+o}:I{2+o}")
    ws[f"D{2+o}"] = "DATA DE INÍCIO DE SEMANA: ____/____/________"
    ws[f"D{2+o}"].font = FONTE_ROTULO
    ws[f"D{2+o}"].alignment = ALINHAR_ESQUERDA

    ws.merge_cells(f"J{2+o}:N{2+o}")
    ws[f"J{2+o}"] = "DATA DE FIM DE SEMANA: ____/____/________"
    ws[f"J{2+o}"].font = FONTE_ROTULO
    ws[f"J{2+o}"].alignment = ALINHAR_ESQUERDA
    ws.row_dimensions[2+o].height = 20

    # Cabeçalho das Colunas
    ws.merge_cells(f"A{3+o}:A{4+o}")
    ws[f"A{3+o}"] = "EQUIPAMENTOS"
    ws[f"A{3+o}"].font = FONTE_ROTULO
    ws[f"A{3+o}"].alignment = ALINHAR_CENTRO_QUEBRA
    ws[f"A{3+o}"].fill = fill_cinza(HEADER_CINZA)

    dias = ["SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO", "DOMINGO"]
    col_idx = 2
    for dia in dias:
        col1 = get_column_letter(col_idx)
        col2 = get_column_letter(col_idx + 1)
        ws.merge_cells(f"{col1}{3+o}:{col2}{3+o}")
        ws[f"{col1}{3+o}"] = dia
        ws[f"{col1}{3+o}"].font = _fonte_branca_negrito()
        ws[f"{col1}{3+o}"].fill = fill_navy()
        ws[f"{col1}{3+o}"].alignment = ALINHAR_CENTRO

        ws[f"{col1}{4+o}"] = "Manhã"
        ws[f"{col2}{4+o}"] = "Noite"
        for c in [col1, col2]:
            ws[f"{c}{4+o}"].font = FONTE_DADO_NEGRITO
            ws[f"{c}{4+o}"].fill = fill_cinza(SUBHEADER_CINZA)
            ws[f"{c}{4+o}"].alignment = ALINHAR_CENTRO
        col_idx += 2

    ws.row_dimensions[3+o].height = 20
    ws.row_dimensions[4+o].height = 18

    # Lista Padrão de Equipamentos (medições só quando demo ou dados reais)
    preenchimento = dict(CONTROLE_DIARIO_DEMO) if ctx.demo else dict(ctx.dados or {})
    start_row = 5 + o
    for i, equipamento in enumerate(CONTROLE_DIARIO_EQUIPAMENTOS):
        r = start_row + i
        ws.cell(row=r, column=1, value=equipamento).font = FONTE_DADO_NEGRITO
        ws.cell(row=r, column=1).alignment = ALINHAR_ESQUERDA
        ws.row_dimensions[r].height = 18
        ws.cell(row=r, column=1).border = BORDER_ALL
        _preencher_medicoes(ws, r, 14, preenchimento.get(equipamento) or ())

    for r in range(3+o, 5+o):
        for c in range(1, 15):
            ws.cell(row=r, column=c).border = BORDER_ALL

    # Rodapé de Temperaturas Ideais e Avisos
    footer_row_1 = start_row + len(CONTROLE_DIARIO_EQUIPAMENTOS) + 1
    ws.merge_cells(f"A{footer_row_1}:N{footer_row_1}")
    ws[f"A{footer_row_1}"] = "TEMPERATURA IDEAL DOS EQUIPAMENTOS"
    ws[f"A{footer_row_1}"].font = _fonte_branca_negrito()
    ws[f"A{footer_row_1}"].fill = fill_navy()
    ws[f"A{footer_row_1}"].alignment = ALINHAR_CENTRO

    footer_row_2 = footer_row_1 + 1
    temp_info = [
        "Pista Fria e Geladeira de 0ºC a 5ºC",
        "Freezers de -12ºC a -18ºC",
        "Estufa quente cozinha Acima 60ºC",
        "Pista quente de 80ºC a 90ºC",
    ]
    ws.merge_cells(f"A{footer_row_2}:C{footer_row_2}")
    ws[f"A{footer_row_2}"] = temp_info[0]
    ws.merge_cells(f"D{footer_row_2}:F{footer_row_2}")
    ws[f"D{footer_row_2}"] = temp_info[1]
    ws.merge_cells(f"G{footer_row_2}:J{footer_row_2}")
    ws[f"G{footer_row_2}"] = temp_info[2]
    ws.merge_cells(f"K{footer_row_2}:N{footer_row_2}")
    ws[f"K{footer_row_2}"] = temp_info[3]

    for c in range(1, 15):
        ws.cell(row=footer_row_2, column=c).font = FONTE_RODAPE
        ws.cell(row=footer_row_2, column=c).alignment = ALINHAR_CENTRO_QUEBRA
        ws.cell(row=footer_row_2, column=c).border = BORDER_ALL

    r_notes = footer_row_2 + 2
    ws.merge_cells(f"A{r_notes}:N{r_notes}")
    ws[f"A{r_notes}"] = (
        "ATENÇÃO: A Temperatura dos equipamentos devem ser medidas e registradas "
        "no início da operação na parte da manhã e, novamente na parte da tarde/noite."
    )
    ws[f"A{r_notes}"].font = FONTE_NOTA

    r_sig = r_notes + 2
    ws.merge_cells(f"A{r_sig}:D{r_sig}")
    ws[f"A{r_sig}"] = "Funcionário Resp. Manhã: _______________"
    ws.merge_cells(f"E{r_sig}:I{r_sig}")
    ws[f"E{r_sig}"] = "Funcionário Resp. Noite: _______________"
    ws.merge_cells(f"J{r_sig}:N{r_sig}")
    ws[f"J{r_sig}"] = "Visto Do Gerente: _______________"

    for c in range(1, 15):
        ws.cell(row=r_sig, column=c).font = FONTE_DADO_NEGRITO

    ws.column_dimensions["A"].width = 28
    for c in range(2, 15):
        ws.column_dimensions[get_column_letter(c)].width = 9


# =========================================================================
# MODELO 2: BUFFET FRIO (REFERÊNCIA PADRÃO)
# =========================================================================
def _buffet_frio(ctx: ContextoModelo) -> None:
    ws = ctx.ws
    o = ctx.offset
    ws.title = "Buffet Frio"
    if o:
        aplicar_banner_simulacao(ws, colunas=5)

    ws.merge_cells(f"A{1+o}:E{1+o}")
    ws[f"A{1+o}"] = f"BUFFET FRIO{ctx.empresa_sufixo}"
    ws[f"A{1+o}"].font = FONTE_TITULO
    ws[f"A{1+o}"].fill = fill_navy()
    ws[f"A{1+o}"].alignment = ALINHAR_CENTRO
    ws.row_dimensions[1+o].height = 28

    ws.merge_cells(f"A{2+o}:B{2+o}")
    ws[f"A{2+o}"] = "CONTROLE TEMPERATURA"
    ws[f"A{2+o}"].font = Font(name="Arial", size=11, bold=True)
    ws[f"A{2+o}"].alignment = ALINHAR_CENTRO

    # Subtítulo opcional (a célula existe no layout de referência; nunca
    # gravamos marca de terceiros — só o texto informado pelo chamador).
    ws[f"C{2+o}"].font = Font(name="Arial", size=10, italic=True, bold=True)
    ws[f"C{2+o}"].alignment = ALINHAR_CENTRO
    if ctx.subtitulo:
        ws[f"C{2+o}"] = ctx.subtitulo

    ws.merge_cells(f"D{2+o}:E{2+o}")
    ws[f"D{2+o}"] = f"ANO: {ctx.ano}"
    ws[f"D{2+o}"].font = FONTE_ROTULO
    ws[f"D{2+o}"].alignment = ALINHAR_CENTRO

    ws.merge_cells(f"A{3+o}:A{4+o}")
    ws[f"A{3+o}"] = "ALIMENTO / ITEM"
    ws[f"A{3+o}"].font = _fonte_branca_negrito()
    ws[f"A{3+o}"].fill = fill_navy()
    ws[f"A{3+o}"].alignment = ALINHAR_CENTRO

    ws.merge_cells(f"B{3+o}:C{3+o}")
    ws[f"B{3+o}"] = f"Data: ____/____/{ctx.ano}"
    ws[f"B{3+o}"].font = FONTE_ROTULO
    ws[f"B{3+o}"].fill = fill_cinza(HEADER_CINZA)
    ws[f"B{3+o}"].alignment = ALINHAR_CENTRO

    ws.merge_cells(f"D{3+o}:E{3+o}")
    ws[f"D{3+o}"] = f"Data: ____/____/{ctx.ano}"
    ws[f"D{3+o}"].font = FONTE_ROTULO
    ws[f"D{3+o}"].fill = fill_cinza(HEADER_CINZA)
    ws[f"D{3+o}"].alignment = ALINHAR_CENTRO

    ws[f"B{4+o}"] = "11:00 hs"
    ws[f"C{4+o}"] = "18:00 hs"
    ws[f"D{4+o}"] = "11:00 hs"
    ws[f"E{4+o}"] = "18:00 hs"

    for col in ["B", "C", "D", "E"]:
        ws[f"{col}{4+o}"].font = FONTE_DADO_NEGRITO
        ws[f"{col}{4+o}"].fill = fill_cinza(SUBHEADER_CINZA)
        ws[f"{col}{4+o}"].alignment = ALINHAR_CENTRO

    # Lista padrão de itens (medições só quando demo ou dados reais)
    preenchimento = dict(BUFFET_FRIO_DEMO) if ctx.demo else dict(ctx.dados or {})
    start_row_2 = 5 + o
    for i, item in enumerate(BUFFET_FRIO_ITENS):
        r = start_row_2 + i
        ws.cell(row=r, column=1, value=item).font = FONTE_DADO
        ws.cell(row=r, column=1).alignment = ALINHAR_ESQUERDA
        ws.row_dimensions[r].height = 17
        ws.cell(row=r, column=1).border = BORDER_ALL
        _preencher_medicoes(ws, r, 4, preenchimento.get(item) or ())

    for r in range(1+o, 5+o):
        for c in range(1, 6):
            ws.cell(row=r, column=c).border = BORDER_ALL

    f_row = start_row_2 + len(BUFFET_FRIO_ITENS) + 1
    ws.merge_cells(f"A{f_row}:C{f_row}")
    ws[f"A{f_row}"] = "Temperatura Ideal: 10ºC"
    ws.merge_cells(f"D{f_row}:E{f_row}")
    ws[f"D{f_row}"] = "Máximo Exposição: 02 Horas"

    ws.merge_cells(f"A{f_row+1}:C{f_row+1}")
    ws[f"A{f_row+1}"] = "Validade: 10ºC a 21ºC"
    ws.merge_cells(f"D{f_row+1}:E{f_row+1}")
    ws[f"D{f_row+1}"] = "Máximo Exposição: 04 Horas"

    ws.merge_cells(f"A{f_row+2}:C{f_row+2}")
    ws[f"A{f_row+2}"] = "Validade Abaixo: 10ºC"
    ws.merge_cells(f"D{f_row+2}:E{f_row+2}")
    ws[f"D{f_row+2}"] = "Responsável Manhã/Noite: _______________"

    for r in range(f_row, f_row + 3):
        for c in range(1, 6):
            cell = ws.cell(row=r, column=c)
            cell.font = FONTE_DADO_NEGRITO
            cell.border = BORDER_ALL
            cell.alignment = ALINHAR_ESQUERDA

    ws.column_dimensions["A"].width = 30
    for col_letter in ["B", "C", "D", "E"]:
        ws.column_dimensions[col_letter].width = 14


def _fonte_branca_negrito() -> Font:
    """Fonte branca em negrito (10pt) usada nos cabeçalhos navy."""
    return Font(name="Arial", size=10, bold=True, color=WHITE_TEXT)


registrar_modelo("controle_diario", _controle_diario)
registrar_modelo("buffet_frio", _buffet_frio)
