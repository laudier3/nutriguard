"""Amostras de demonstração (SIMULAÇÃO) — referência exata do sistema.

Estas listas reproduzem, caractere por caractere, as listas padrão de
equipamentos/itens e os valores de exemplo da planilha de referência.

IMPORTANTE (política de honestidade do projeto):
  * Estes valores NUNCA são gravados como registro real.
  * Eles só entram na planilha quando o chamador opta por `demo=True`,
    caso em que o arquivo recebe a faixa vermelha
    "SIMULAÇÃO — NÃO UTILIZAR COMO REGISTRO REAL".
  * Medições reais entram apenas via `dados_medicoes` (fornecidas pelo
    chamador) — o gerador não inventa medições, horários, assinaturas
    ou responsáveis.
"""

# MODELO 1 — Controle Diário de Temperaturas (22 equipamentos × 14 medições:
# seg..dom × manhã/noite). Os valores são apenas amostra de demonstração.
CONTROLE_DIARIO_DEMO = [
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
    ("Pista Quente - Buffet", ["85ºc", "86ºc", "87ºc", "81.3", "80ºc", "86ºc", "87ºc", "86ºc", "81ºc", "86ºc", "81ºc", "", "", ""]),
]

# MODELO 2 — Buffet Frio (49 itens × 4 medições: 1º controle 11:00/18:00 e
# 2º controle 11:00/18:00). Valores apenas de demonstração.
BUFFET_FRIO_DEMO = [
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
    ("Torta Holandesa", ["—", "—", "—", ""]),
]

CONTROLE_DIARIO_EQUIPAMENTOS = [nome for nome, _ in CONTROLE_DIARIO_DEMO]
BUFFET_FRIO_ITENS = [item for item, _ in BUFFET_FRIO_DEMO]
