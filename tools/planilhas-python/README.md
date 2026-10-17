# Gerador de Planilhas Sanitárias (.xlsx) — Python/openpyxl

Implementação **de referência padrão exata** do projeto, colada sem omissões
(`gerador_planilhas/planilhas.py`). Gera as duas planilhas oficiais:

| `modelo_escolhido` | Planilha |
|---|---|
| `controle_diario` | Controle Diário de Temperaturas — 14 colunas (seg–dom × manhã/noite), 22 equipamentos com medições preenchidas, rodapé de temperaturas ideais, aviso e assinaturas |
| `buffet_frio` | Controle do Buffet Frio — 49 itens com medições, horários 11:00/18:00 e rodapé de regras de exposição |

## Instalação

```bash
cd tools/planilhas-python
pip install -r requirements.txt   # openpyxl + Pillow
```

## Uso — Python

```python
from gerador_planilhas import gerar_planilha_modelo

# Empresa vazia (padrão): título limpo + campos em branco para preenchimento manual
gerar_planilha_modelo("controle_diario", arquivo_saida="semana.xlsx")

# Com empresa no título e logotipo no topo
gerar_planilha_modelo(
    "controle_diario",
    nome_empresa="Minha Empresa",   # → "CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA"
    logo_path="logo.png",
)

gerar_planilha_modelo("buffet_frio")
```

Assinatura exata da referência:

```python
gerar_planilha_modelo(modelo_escolhido="controle_diario", nome_empresa="", logo_path=None, arquivo_saida=None)
```

## Uso — linha de comando

```bash
python -m gerador_planilhas --modelo controle_diario
python -m gerador_planilhas --modelo buffet_frio --empresa "Minha Empresa" --logo logo.png --saida buffet.xlsx
```

## Testes

```bash
cd tools/planilhas-python
python -m unittest discover -s tests -v
```

Os testes reabrem os `.xlsx` gerados e conferem a estrutura exata da
referência: títulos, sufixo de empresa, 22 equipamentos / 49 itens com as
medições da referência, rodapés, logotipo (válido/inválido) e nome de
arquivo de saída.

## Nota de escopo

Este módulo é a implementação de referência do gerador de planilhas. A
plataforma web (NestJS/Next) segue com o seu próprio pipeline de exportação
TypeScript — os dois convivem no monorepo sem alterações mútuas.
