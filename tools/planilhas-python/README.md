# Gerador de Planilhas Sanitárias (.xlsx) — Python/openpyxl

Módulo Python do projeto NutriGuards que gera planilhas Excel dinâmicas nos
**modelos padrão de referência** do sistema, com `openpyxl`.

> **Arquitetura honesta:** o backend do NutriGuards é NestJS (TypeScript) e
> continua exportando via `exceljs` na plataforma web. Este módulo é
> **standalone** no monorepo — API Python + CLI, pronto para uso por scripts,
> automações ou para ser chamado por outros serviços via subprocess. Ele não
> substitui nem altera o pipeline TypeScript existente.

## Modelos disponíveis

| `modelo_escolhido` | Descrição |
|---|---|
| `controle_diario` | Controle Diário de Temperaturas de Equipamentos — 14 colunas (seg–dom × manhã/noite), 22 equipamentos padrão, rodapé de temperaturas ideais, avisos e linhas de assinatura |
| `buffet_frio` | Controle do Buffet Frio — 49 itens, horários 11:00/18:00 (1º e 2º controle), rodapé com temperatura ideal, validade, exposição máxima e responsável |

O layout, a formatação (azul-marinho `1B365D`, células mescladas, bordas),
os textos de rodapé e as listas reproduzem **exatamente** as planilhas padrão
de referência. Novos modelos entram via `registrar_modelo()` — veja abaixo.

## Instalação

```bash
cd tools/planilhas-python
pip install -r requirements.txt   # openpyxl + Pillow
```

## Uso — Python

```python
from gerador_planilhas import gerar_planilha_modelo, listar_modelos

# 1) Sem empresa e sem logo: título simples + linhas de preenchimento
#    (SEMANAL: ____ / DATA ____/____/____); medições em branco.
gerar_planilha_modelo("controle_diario", arquivo_saida="semana.xlsx")

# 2) Com empresa no título e logotipo no topo
gerar_planilha_modelo(
    "controle_diario",
    nome_empresa="Minha Empresa",        # → "CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA"
    logo_path="logo.png",
)

# 3) Demonstração: amostra pré-preenchida, arquivo marcado no topo com a
#    faixa vermelha "SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL"
gerar_planilha_modelo("buffet_frio", demo=True)

# 4) Registro real: medições fornecidas por quem chama (nunca inventadas)
gerar_planilha_modelo(
    "controle_diario",
    dados_medicoes={
        "Camera congelada": ["-15", "-16", "-14", "-15", "-16"],
        "Pista quente - Buffet": ["85", "86", "87"],
    },
)
```

### Parâmetros de `gerar_planilha_modelo`

| Parâmetro | Padrão | Efeito |
|---|---|---|
| `modelo_escolhido` | `"controle_diario"` | Modelo registrado; `listar_modelos()` lista os disponíveis |
| `nome_empresa` | `""` | Entra no título (` - MINHA EMPRESA`); vazio → sem sufixo e campos com linhas de preenchimento |
| `logo_path` | `None` | Imagem (PNG/JPG) inserida no topo; erro de arquivo vira aviso, sem interromper |
| `arquivo_saida` | `"<modelo>.xlsx"` | Caminho do arquivo gerado |
| `ano` | ano atual | Ano dos campos "ANO:" / "Data: ____/____/2026" |
| `subtitulo` | `""` | Texto opcional ao lado de "CONTROLE TEMPERATURA" (buffet_frio) |
| `dados_medicoes` | `None` | Medições reais por linha (`{nome: [valores]}`); linhas sem entrada saem em branco |
| `demo` | `False` | Preenche com a amostra de demonstração e marca o arquivo como SIMULAÇÃO |

## Uso — linha de comando

```bash
python -m gerador_planilhas --modelo controle_diario
python -m gerador_planilhas --modelo buffet_frio --empresa "Minha Empresa" --logo logo.png --saida buffet.xlsx
python -m gerador_planilhas --modelo controle_diario --demo --saida demo.xlsx
```

## Política de honestidade (obrigatória no projeto)

1. **Nunca inventa dados.** Sem `demo` e sem `dados_medicoes`, as células de
   medição saem em branco — estrutura completa, pronta para preenchimento
   manual. O gerador não cria medições, horários, assinaturas ou responsáveis.
2. **Demonstração é sempre marcada.** `demo=True` usa a amostra padrão do
   sistema e insere a faixa vermelha
   `SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL` na primeira linha. Um arquivo
   de demonstração nunca pode ser confundido com um registro sanitário real.
3. **`demo` e `dados_medicoes` são mutuamente exclusivos** (ValueError), para
   que amostra e dados reais jamais se misturem.
4. **Sem marcas de terceiros.** A célula de subtítulo do buffet só recebe
   texto informado pelo chamador; nada é gravado por padrão.
5. **Limites são parâmetros operacionais.** As faixas do rodapé
   ("Pista Fria e Geladeira de 0ºC a 5ºC", "Temperatura Ideal: 10ºC", etc.)
   são parâmetros internos de operação do sistema de referência — não são
   apresentados como exigência legal.

## Extensibilidade

```python
from gerador_planilhas import ContextoModelo, registrar_modelo, gerar_planilha_modelo

def meu_modelo(ctx: ContextoModelo) -> None:
    ctx.ws.title = "Meu Modelo"
    ctx.ws["A1"] = f"MEU MODELO{ctx.empresa_sufixo}"
    # ctx.ws, ctx.logo, ctx.demo, ctx.dados, ctx.ano, ctx.offset ...

registrar_modelo("meu_modelo", meu_modelo)
gerar_planilha_modelo("meu_modelo", nome_empresa="Acme")
```

O contexto entrega tudo o que o construtor precisa: worksheet, sufixo de
empresa, logo já carregado, ano, subtítulo, flag `demo`, medições fornecidas
e o `offset` de linha (1 quando a faixa de SIMULAÇÃO ocupa a linha 1 — os
construtores devem somar `ctx.offset` às linhas da referência).

## Testes

```bash
cd tools/planilhas-python
python -m unittest discover -s tests -v
```

Os testes reabrem os `.xlsx` gerados e conferem títulos, sufixo de empresa,
linhas de preenchimento, 22 equipamentos / 49 itens da referência, medições
em branco por padrão, preenchimento de demo com faixa de SIMULAÇÃO, injeção
de dados reais, rodapés, logo (válida/inválida) e o registro de novos modelos.

## Integração opcional com Node (subprocess)

O backend NestJS **não** tem runtime Python configurado (a integração não
está ativa). Se um dia quiser usá-lo a partir do Node:

```js
const { execFile } = require('node:child_process');
execFile('python3', ['-m', 'gerador_planilhas', '--modelo', 'controle_diario',
  '--empresa', 'Acme', '--saida', '/tmp/semana.xlsx'], { cwd: 'tools/planilhas-python' },
  (err, stdout) => console.log(stdout));
```

Para isso funcionar no contêiner da API seria preciso adicionar Python +
dependências à imagem Docker — decisão de infraestrutura ainda não tomada.
