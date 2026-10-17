"""Estilos visuais padrão e aviso de simulação compartilhados pelos modelos.

Paleta, fontes e bordas idênticas à planilha padrão de referência do sistema.
"""

from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

# Paleta de referência (1B365D = azul-marinho do cabeçalho padrão)
NAVY_HEADER = "1B365D"
WHITE_TEXT = "FFFFFF"
HEADER_CINZA = "E5E7EB"
SUBHEADER_CINZA = "F3F4F6"
BANNER_SIMULACAO = "C62828"

# Texto que marca planilhas de demonstração — nunca podem ser usadas como registro real.
SIMULACAO_AVISO = "SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL"

_thin = Side(border_style="thin", color="000000")
BORDER_ALL = Border(left=_thin, right=_thin, top=_thin, bottom=_thin)

FONTE_TITULO = Font(name="Arial", size=14, bold=True, color=WHITE_TEXT)
FONTE_ROTULO = Font(name="Arial", size=10, bold=True)
FONTE_DADO = Font(name="Arial", size=9)
FONTE_DADO_NEGRITO = Font(name="Arial", size=9, bold=True)
FONTE_NOTA = Font(name="Arial", size=9, italic=True)
FONTE_RODAPE = Font(name="Arial", size=8, bold=True)

ALINHAR_CENTRO = Alignment(horizontal="center", vertical="center")
ALINHAR_CENTRO_QUEBRA = Alignment(horizontal="center", vertical="center", wrap_text=True)
ALINHAR_ESQUERDA = Alignment(horizontal="left", vertical="center")


def fill_navy() -> PatternFill:
    return PatternFill(start_color=NAVY_HEADER, end_color=NAVY_HEADER, fill_type="solid")


def fill_cinza(cor: str) -> PatternFill:
    return PatternFill(start_color=cor, end_color=cor, fill_type="solid")


def aplicar_banner_simulacao(ws: Worksheet, colunas: int, linha: int = 1) -> None:
    """Marca visivelmente a planilha como simulação, no topo (linha 1)."""
    letra_final = get_column_letter(colunas)
    ws.merge_cells(f"A{linha}:{letra_final}{linha}")
    celula = ws[f"A{linha}"]
    celula.value = SIMULACAO_AVISO
    celula.font = Font(name="Arial", size=10, bold=True, color=WHITE_TEXT)
    celula.fill = PatternFill(
        start_color=BANNER_SIMULACAO, end_color=BANNER_SIMULACAO, fill_type="solid"
    )
    celula.alignment = ALINHAR_CENTRO
    ws.row_dimensions[linha].height = 20
