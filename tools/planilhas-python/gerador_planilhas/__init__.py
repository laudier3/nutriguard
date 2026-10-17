"""Gerador de planilhas sanitárias (.xlsx) — implementação de referência.

O código em ``planilhas.py`` é a referência padrão exata do projeto
(openpyxl), colada sem omissões: modelos ``controle_diario`` e
``buffet_frio``, nome de empresa opcional, logótipo opcional e escolha
dinâmica de modelo via ``modelo_escolhido``.
"""

from .planilhas import gerar_planilha_modelo

__version__ = "2.0.0"

__all__ = ["gerar_planilha_modelo"]
