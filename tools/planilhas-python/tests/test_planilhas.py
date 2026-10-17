"""Testes do gerador de referência — reabrem os .xlsx gerados e conferem.

Rodar a partir de tools/planilhas-python:
    python -m unittest discover -s tests -v
"""
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

from openpyxl import load_workbook

from gerador_planilhas import gerar_planilha_modelo


class BaseTeste(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def saida(self, nome: str) -> str:
        return str(self.dir / nome)

    def abrir(self, nome: str):
        return load_workbook(self.dir / nome)


class TesteControleDiario(BaseTeste):
    def test_estrutura_completa_da_referencia(self):
        saida = gerar_planilha_modelo(
            "controle_diario", arquivo_saida=self.saida("a.xlsx")
        )
        self.assertEqual(saida, self.saida("a.xlsx"))
        ws = self.abrir("a.xlsx").active
        self.assertEqual(ws.title, "Controle Diário")
        self.assertEqual(ws["A1"].value, "CONTROLE DIÁRIO DE TEMPERATURAS")
        self.assertTrue(ws["A2"].value.startswith("SEMANAL: ____"))
        self.assertIn("DATA DE INÍCIO DE SEMANA", ws["D2"].value)
        self.assertIn("DATA DE FIM DE SEMANA", ws["J2"].value)
        self.assertEqual(ws["A3"].value, "EQUIPAMENTOS")
        self.assertEqual(ws["B3"].value, "SEGUNDA")
        self.assertEqual(ws["B4"].value, "Manhã")
        self.assertEqual(ws["C4"].value, "Noite")
        self.assertEqual(ws["O4"].value, "Noite")  # domingo/noite (14ª coluna)

    def test_22_equipamentos_com_medicoes_da_referencia(self):
        gerar_planilha_modelo("controle_diario", arquivo_saida=self.saida("b.xlsx"))
        ws = self.abrir("b.xlsx").active
        self.assertEqual(ws.cell(row=5, column=1).value, "Camera congelada")
        self.assertEqual(ws.cell(row=26, column=1).value, "Pista Quente - Buffet")
        self.assertIsNone(ws.cell(row=27, column=1).value)
        # medições preenchidas conforme a referência (incluindo vazias "")
        self.assertEqual(ws.cell(row=5, column=2).value, "-15ºc")
        self.assertEqual(ws.cell(row=5, column=13).value, "-16ºc")
        self.assertIn(ws.cell(row=5, column=14).value, (None, ""))  # 12ª medição: ""
        self.assertEqual(ws.cell(row=15, column=2).value, "82ºc")  # Estufa Quente
        self.assertEqual(ws.cell(row=26, column=2).value, "85ºc")  # Pista Quente

    def test_nome_empresa_no_titulo_e_semanal(self):
        gerar_planilha_modelo(
            "controle_diario", nome_empresa="Minha Empresa",
            arquivo_saida=self.saida("c.xlsx"),
        )
        ws = self.abrir("c.xlsx").active
        self.assertEqual(
            ws["A1"].value, "CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA"
        )
        self.assertEqual(ws["A2"].value, "SEMANAL: MINHA EMPRESA")

    def test_rodape_da_referencia(self):
        gerar_planilha_modelo("controle_diario", arquivo_saida=self.saida("d.xlsx"))
        ws = self.abrir("d.xlsx").active
        self.assertEqual(ws["A28"].value, "TEMPERATURA IDEAL DOS EQUIPAMENTOS")
        self.assertEqual(ws["A29"].value, "Pista Fria e Geladeira de 0ºC a 5ºC")
        self.assertEqual(ws["D29"].value, "Freezers de -12ºC a -18ºC")
        self.assertEqual(ws["G29"].value, "Estufa quente cozinha Acima 60ºC")
        self.assertEqual(ws["K29"].value, "Pista quente de 80ºC a 90ºC")
        self.assertIn("ATENÇÃO", ws["A31"].value)
        self.assertEqual(ws["A33"].value, "Funcionário Resp. Manhã: _______________")
        self.assertEqual(ws["E33"].value, "Funcionário Resp. Noite: _______________")
        self.assertEqual(ws["J33"].value, "Visto Do Gerente: _______________")


class TesteBuffetFrio(BaseTeste):
    def test_estrutura_e_49_itens_da_referencia(self):
        gerar_planilha_modelo("buffet_frio", arquivo_saida=self.saida("e.xlsx"))
        ws = self.abrir("e.xlsx").active
        self.assertEqual(ws.title, "Buffet Frio")
        self.assertEqual(ws["A1"].value, "BUFFET FRIO")
        self.assertEqual(ws["A2"].value, "CONTROLE TEMPERATURA")
        self.assertEqual(ws["C2"].value, "Nutri In Ação")  # referência exata
        self.assertEqual(ws["D2"].value, "ANO: 2026")
        self.assertEqual(ws["A3"].value, "ALIMENTO / ITEM")
        self.assertEqual(ws["B3"].value, "Data: ____/____/2026")
        self.assertEqual(ws["D3"].value, "Data: ____/____/2026")
        self.assertEqual(ws["B4"].value, "11:00 hs")
        self.assertEqual(ws["C4"].value, "18:00 hs")
        self.assertEqual(ws["D4"].value, "11:00 hs")
        self.assertEqual(ws["E4"].value, "18:00 hs")
        self.assertEqual(ws["A5"].value, "Abóbora")
        self.assertEqual(ws["A53"].value, "Torta Holandesa")
        self.assertIsNone(ws.cell(row=54, column=1).value)
        self.assertEqual(ws.cell(row=5, column=2).value, "11.1")
        self.assertEqual(ws.cell(row=6, column=2).value, "—")  # Abobrinha
        self.assertIn(ws.cell(row=5, column=5).value, (None, ""))  # 4ª medição: ""

    def test_nome_empresa_no_titulo(self):
        gerar_planilha_modelo(
            "buffet_frio", nome_empresa="Minha Empresa",
            arquivo_saida=self.saida("f.xlsx"),
        )
        ws = self.abrir("f.xlsx").active
        self.assertEqual(ws["A1"].value, "BUFFET FRIO - MINHA EMPRESA")

    def test_rodape_da_referencia(self):
        gerar_planilha_modelo("buffet_frio", arquivo_saida=self.saida("g.xlsx"))
        ws = self.abrir("g.xlsx").active
        self.assertEqual(ws["A55"].value, "Temperatura Ideal: 10ºC")
        self.assertEqual(ws["D55"].value, "Máximo Exposição: 02 Horas")
        self.assertEqual(ws["A56"].value, "Validade: 10ºC a 21ºC")
        self.assertEqual(ws["D56"].value, "Máximo Exposição: 04 Horas")
        self.assertEqual(ws["A57"].value, "Validade Abaixo: 10ºC")
        self.assertEqual(
            ws["D57"].value, "Responsável Manhã/Noite: _______________"
        )


class TesteLogotipo(BaseTeste):
    def test_logo_valida_inserida_no_topo(self):
        try:
            from PIL import Image as PILImage
        except ImportError:
            self.skipTest("Pillow não disponível")
        logo = self.dir / "logo.png"
        PILImage.new("RGB", (240, 90), color=(27, 54, 93)).save(logo)
        gerar_planilha_modelo(
            "controle_diario", logo_path=str(logo),
            arquivo_saida=self.saida("h.xlsx"),
        )
        ws = self.abrir("h.xlsx").active
        self.assertEqual(len(ws._images), 1)
        self.assertEqual(ws._images[0].anchor._from.col, 0)  # ancorada em A1

    def test_logo_invalida_avisa_e_nao_quebra(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            saida = gerar_planilha_modelo(
                "controle_diario", logo_path=self.dir / "nao_existe.png",
                arquivo_saida=self.saida("i.xlsx"),
            )
        self.assertTrue(Path(saida).exists())
        self.assertIn("Aviso ao carregar logo", buf.getvalue())
        self.assertEqual(len(self.abrir("i.xlsx").active._images), 0)


if __name__ == "__main__":
    unittest.main()
