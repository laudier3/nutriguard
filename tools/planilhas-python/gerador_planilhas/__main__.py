"""Interface de linha de comando do gerador de planilhas de referência.

Exemplos::

    python -m gerador_planilhas --modelo controle_diario
    python -m gerador_planilhas --modelo buffet_frio --empresa "Minha Empresa" \
        --logo logo.png --saida buffet.xlsx
"""
from __future__ import annotations

import argparse
from typing import List, Optional

from .planilhas import gerar_planilha_modelo


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="gerador_planilhas",
        description="Gera as planilhas padrão de referência (.xlsx) do projeto.",
    )
    parser.add_argument(
        "--modelo",
        default="controle_diario",
        help="Modelo de planilha: controle_diario ou buffet_frio.",
    )
    parser.add_argument(
        "--empresa",
        default="",
        help="Nome da empresa (opcional; entra no título do cabeçalho).",
    )
    parser.add_argument(
        "--logo",
        default=None,
        help="Caminho de imagem do logotipo (opcional; inserida no topo).",
    )
    parser.add_argument(
        "--saida",
        default=None,
        help="Arquivo .xlsx de saída (padrão: <modelo>.xlsx).",
    )
    args = parser.parse_args(argv)

    saida = gerar_planilha_modelo(
        modelo_escolhido=args.modelo,
        nome_empresa=args.empresa,
        logo_path=args.logo,
        arquivo_saida=args.saida,
    )
    print(f"Planilha gerada: {saida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
