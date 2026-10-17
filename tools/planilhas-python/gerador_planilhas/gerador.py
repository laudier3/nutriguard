"""API pública do gerador de planilhas sanitárias (.xlsx) com openpyxl.

Uso básico::

    from gerador_planilhas import gerar_planilha_modelo

    # Estrutura completa, medições em branco (nada é inventado)
    gerar_planilha_modelo("controle_diario", arquivo_saida="semana.xlsx")

    # Com empresa no título e logotipo no topo
    gerar_planilha_modelo(
        "controle_diario",
        nome_empresa="Minha Empresa",
        logo_path="logo.png",
    )

    # Demonstração (amostra pré-preenchida, marcada como SIMULAÇÃO)
    gerar_planilha_modelo("buffet_frio", demo=True)

    # Registro real: medições fornecidas pelo chamador
    gerar_planilha_modelo(
        "controle_diario",
        dados_medicoes={"Camera congelada": ["-15", "-16", "-14"]},
    )

Política de honestidade: o gerador nunca inventa medições, horários,
assinaturas ou responsáveis. Sem `demo` e sem `dados_medicoes`, as células
de medição saem em branco (estrutura completa, pronta para preenchimento
manual). A amostra de demonstração só entra com `demo=True` e o arquivo
recebe a faixa vermelha "SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL".
"""
from __future__ import annotations

import warnings
from datetime import datetime
from pathlib import Path
from typing import Mapping, Optional, Sequence, Union

import openpyxl
from openpyxl.drawing.image import Image as ImagemPlanilha

from .modelos import MODELOS, ContextoModelo, listar_modelos, registrar_modelo  # noqa: F401


def gerar_planilha_modelo(
    modelo_escolhido: str = "controle_diario",
    nome_empresa: str = "",
    logo_path: Union[str, Path, None] = None,
    arquivo_saida: Union[str, Path, None] = None,
    ano: Optional[int] = None,
    subtitulo: str = "",
    dados_medicoes: Optional[Mapping[str, Sequence[str]]] = None,
    demo: bool = False,
) -> Path:
    """Gera uma planilha no modelo escolhido e retorna o caminho do arquivo.

    Parâmetros:
        modelo_escolhido: nome do modelo registrado ("controle_diario",
            "buffet_frio", ...). Consulte ``listar_modelos()``.
        nome_empresa: opcional. Se preenchido, entra no título
            (ex.: "CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA");
            vazio, o título sai sem sufixo e os campos de empresa/semana
            ficam com linhas de preenchimento (________).
        logo_path: opcional. Caminho de imagem (PNG/JPG) inserida no topo;
            erro de carregamento gera aviso, sem interromper a geração.
        arquivo_saida: caminho do .xlsx; padrão "<modelo>.xlsx".
        ano: ano usado nos campos de data/ANO; padrão o ano atual.
        subtitulo: texto opcional da célula ao lado de "CONTROLE TEMPERATURA"
            (modelo buffet_frio); vazio por padrão.
        dados_medicoes: mapeamento nome-da-linha -> valores de medição
            (registros reais fornecidos pelo chamador). Linhas sem entrada
            saem em branco.
        demo: se True, preenche com a amostra de demonstração do sistema e
            marca o arquivo com "SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL".
    """
    if modelo_escolhido not in MODELOS:
        disponiveis = ", ".join(listar_modelos())
        raise ValueError(
            f"Modelo desconhecido: {modelo_escolhido!r}. "
            f"Modelos disponíveis: {disponiveis}."
        )
    if demo and dados_medicoes:
        raise ValueError(
            "Use `demo=True` OU `dados_medicoes`, não os dois: a amostra de "
            "demonstração nunca deve ser misturada com medições reais."
        )

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.views.sheetView[0].showGridLines = True

    empresa_str = (
        f" - {nome_empresa.strip().upper()}"
        if nome_empresa and nome_empresa.strip()
        else ""
    )
    offset = 1 if demo else 0

    logo = None
    if logo_path:
        try:
            logo = ImagemPlanilha(str(logo_path))
            logo.width = 120
            logo.height = 45
            # Linha 1 quando não há faixa de simulação; com demo, fica sobre
            # a linha do título (abaixo da faixa).
            ws.add_image(logo, f"A{1 + offset}")
        except Exception as e:  # pragma: no cover - caminho depende do ambiente
            warnings.warn(f"Aviso ao carregar logo: {e}", UserWarning)

    if dados_medicoes:
        desconhecidas = [
            linha for linha in dados_medicoes if not _linha_conhecida(modelo_escolhido, linha)
        ]
        if desconhecidas:
            warnings.warn(
                "dados_medicoes contém linhas que não pertencem ao modelo "
                f"{modelo_escolhido!r} e serão ignoradas: {', '.join(desconhecidas)}",
                UserWarning,
            )

    contexto = ContextoModelo(
        ws=ws,
        nome_empresa=nome_empresa.strip(),
        empresa_sufixo=empresa_str,
        logo=logo,
        ano=ano if ano else datetime.now().year,
        subtitulo=subtitulo,
        demo=demo,
        dados=dados_medicoes,
        offset=offset,
    )
    MODELOS[modelo_escolhido](contexto)

    out_name = Path(arquivo_saida) if arquivo_saida else Path(f"{modelo_escolhido}.xlsx")
    wb.save(out_name)
    return out_name


def _linha_conhecida(modelo: str, linha: str) -> bool:
    """Verifica se o nome da linha existe na lista padrão do modelo."""
    from .dados_demo import (
        BUFFET_FRIO_ITENS,
        CONTROLE_DIARIO_EQUIPAMENTOS,
    )

    linhas = {
        "controle_diario": CONTROLE_DIARIO_EQUIPAMENTOS,
        "buffet_frio": BUFFET_FRIO_ITENS,
    }.get(modelo)
    return linha in linhas if linhas else True
