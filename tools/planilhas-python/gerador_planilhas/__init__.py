"""Gerador de planilhas sanitárias (.xlsx) dinâmicas com openpyxl.

Modelos padrão de referência: ``controle_diario`` (Controle Diário de
Temperaturas de Equipamentos) e ``buffet_frio`` (Controle do Buffet Frio).
Extensível via ``registrar_modelo``.
"""

from .estilos import SIMULACAO_AVISO
from .gerador import gerar_planilha_modelo
from .modelos import ContextoModelo, listar_modelos, registrar_modelo

__version__ = "1.0.0"

__all__ = [
    "ContextoModelo",
    "SIMULACAO_AVISO",
    "gerar_planilha_modelo",
    "listar_modelos",
    "registrar_modelo",
]
