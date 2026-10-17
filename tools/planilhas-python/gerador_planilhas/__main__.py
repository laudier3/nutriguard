"""Interface de linha de comando do gerador de planilhas.

Exemplos::

    python -m gerador_planilhas --modelo controle_diario
    python -m gerador_planilhas --modelo buffet_frio --empresa "Minha Empresa" \
        --logo logo.png --saida buffet.xlsx
    python -m gerador_planilhas --modelo controle_diario --demo
"""
from __future__ import annotations

import argparse
from typing import List, Optional

from .gerador import gerar_planilha_modelo
from .modelos import listar_modelos


def main(argv: Optional[List[str]] = None) -> int:
    disponiveis = listar_modelos()
    parser = argparse.ArgumentParser(
        prog="gerador_planilhas",
        description="Gera planilhas sanitárias .xlsx nos modelos padrão do sistema.",
    )
    parser.add_argument(
        "--modelo",
        default="controle_diario",
        help=f"Modelo de planilha. Disponíveis: {', '.join(disponiveis)}.",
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
    parser.add_argument(
        "--ano",
        type=int,
        default=None,
        help="Ano dos campos de data (padrão: ano atual).",
    )
    parser.add_argument(
        "--subtitulo",
        default="",
        help="Subtítulo opcional (modelo buffet_frio).",
    )
    parser.add_argument(
        "--demo",
        action="store_true",
        help="Preenche com a amostra de demonstração e marca o arquivo como SIMULAÇÃO.",
    )
    args = parser.parse_args(argv)

    saida = gerar_planilha_modelo(
        modelo_escolhido=args.modelo,
        nome_empresa=args.empresa,
        logo_path=args.logo,
        arquivo_saida=args.saida,
        ano=args.ano,
        subtitulo=args.subtitulo,
        demo=args.demo,
    )
    print(f"Planilha gerada: {saida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
