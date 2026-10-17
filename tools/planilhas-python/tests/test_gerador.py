"""Testes do gerador de planilhas (reabrem os .xlsx gerados e conferem).

Rodar a partir de tools/planilhas-python:
    python -m unittest discover -s tests -v
"""
import tempfile
import unittest
import warnings
from pathlib import Path

from openpyxl import load_workbook

from gerador_planilhas import (
    SIMULACAO_AVISO,
    ContextoModelo,
    gerar_planilha_modelo,
    listar_modelos,
    registrar_modelo,
)
from gerador_planilhas.dados_demo import (
    BUFFET_FRIO_DEMO,
    CONTROLE_DIARIO_DEMO,
)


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
    def test_sem_empresa_titulo_e_linha_de_preenchimento(self):
        gerar_planilha_modelo("controle_diario", arquivo_saida=self.saida("a.xlsx"))
        ws = self.abrir("a.xlsx").active
        self.assertEqual(ws.title, "Controle Diário")
        self.assertEqual(ws["A1"].value, "CONTROLE DIÁRIO DE TEMPERATURAS")
        self.assertTrue(ws["A2"].value.startswith("SEMANAL: ____"))
        self.assertIn("DATA DE INÍCIO DE SEMANA", ws["D2"].value)

    def test_com_empresa_sufixo_no_titulo_e_semanal(self):
        gerar_planilha_modelo(
            "controle_diario", nome_empresa="Minha Empresa", arquivo_saida=self.saida("b.xlsx")
        )
        ws = self.abrir("b.xlsx").active
        self.assertEqual(
            ws["A1"].value, "CONTROLE DIÁRIO DE TEMPERATURAS - MINHA EMPRESA"
        )
        self.assertEqual(ws["A2"].value, "SEMANAL: MINHA EMPRESA")

    def test_22_equipamentos_e_medicoes_em_branco(self):
        gerar_planilha_modelo("controle_diario", arquivo_saida=self.saida("c.xlsx"))
        ws = self.abrir("c.xlsx").active
        # 22 linhas de equipamentos (5..26), primeira e última da referência
        self.assertEqual(ws.cell(row=5, column=1).value, "Camera congelada")
        self.assertEqual(ws.cell(row=26, column=1).value, "Pista Quente - Buffet")
        self.assertIsNone(ws.cell(row=27, column=1).value)
        # nada inventado: todas as células de medição vazias
        for r in range(5, 27):
            for c in range(2, 16):
                self.assertIsNone(ws.cell(row=r, column=c).value)

    def test_cabecalhos_e_rodape_da_referencia(self):
        gerar_planilha_modelo("controle_diario", arquivo_saida=self.saida("d.xlsx"))
        ws = self.abrir("d.xlsx").active
        self.assertEqual(ws["B3"].value, "SEGUNDA")
        self.assertEqual(ws["B4"].value, "Manhã")
        self.assertEqual(ws["C4"].value, "Noite")
        self.assertEqual(ws["O4"].value, "Noite")  # domingo/noite (14ª coluna)
        self.assertEqual(ws["A28"].value, "TEMPERATURA IDEAL DOS EQUIPAMENTOS")
        self.assertEqual(ws["A29"].value, "Pista Fria e Geladeira de 0ºC a 5ºC")
        self.assertEqual(ws["D29"].value, "Freezers de -12ºC a -18ºC")
        self.assertEqual(ws["G29"].value, "Estufa quente cozinha Acima 60ºC")
        self.assertEqual(ws["K29"].value, "Pista quente de 80ºC a 90ºC")
        self.assertIn("ATENÇÃO", ws["A31"].value)
        self.assertEqual(ws["A33"].value, "Funcionário Resp. Manhã: _______________")
        self.assertEqual(ws["J33"].value, "Visto Do Gerente: _______________")

    def test_demo_preenchida_com_faixa_de_simulacao(self):
        gerar_planilha_modelo("controle_diario", demo=True, arquivo_saida=self.saida("e.xlsx"))
        ws = self.abrir("e.xlsx").active
        self.assertEqual(ws["A1"].value, SIMULACAO_AVISO)
        # conteúdo deslocado 1 linha pela faixa
        self.assertEqual(ws["A2"].value, "CONTROLE DIÁRIO DE TEMPERATURAS")
        # amostra da referência na 1ª linha de dados (agora na linha 6)
        self.assertEqual(ws.cell(row=6, column=1).value, "Camera congelada")
        self.assertEqual(ws.cell(row=6, column=2).value, "-15ºc")
        self.assertEqual(ws.cell(row=6, column=13).value, "-16ºc")
        self.assertIsNone(ws.cell(row=6, column=14).value)  # 12ª medição: ""
        self.assertIsNone(ws.cell(row=6, column=15).value)
        # todas as 22 linhas têm medições de demonstração
        for i, (_, vals) in enumerate(CONTROLE_DIARIO_DEMO):
            r = 6 + i
            esperadas = [v for v in vals if v]
            self.assertTrue(esperadas, f"linha de demo sem valores: {r}")
            self.assertEqual(
                ws.cell(row=r, column=2).value, vals[0],
                f"linha {r} não bate com a referência",
            )

    def test_dados_reais_injetados(self):
        gerar_planilha_modelo(
            "controle_diario",
            dados_medicoes={"Camera congelada": ["-15", "-16", "-14"]},
            arquivo_saida=self.saida("f.xlsx"),
        )
        ws = self.abrir("f.xlsx").active
        self.assertEqual(ws["B5"].value, "-15")
        self.assertEqual(ws["C5"].value, "-16")
        self.assertEqual(ws["D5"].value, "-14")
        self.assertIsNone(ws["E5"].value)  # demais células da linha vazias
        self.assertIsNone(ws["B6"].value)  # outras linhas intocadas
        self.assertNotIn("SIMULAÇÃO", ws["A1"].value)  # sem faixa: não é demo

    def test_linha_desconhecida_gera_aviso(self):
        with self.assertWarns(UserWarning):
            gerar_planilha_modelo(
                "controle_diario",
                dados_medicoes={"Equipamento Inexistente": ["1"]},
                arquivo_saida=self.saida("g.xlsx"),
            )


class TesteBuffetFrio(BaseTeste):
    def test_49_itens_e_medicoes_em_branco(self):
        gerar_planilha_modelo("buffet_frio", arquivo_saida=self.saida("h.xlsx"))
        ws = self.abrir("h.xlsx").active
        self.assertEqual(ws.title, "Buffet Frio")
        self.assertEqual(ws["A1"].value, "BUFFET FRIO")
        self.assertEqual(ws["A5"].value, "Abóbora")
        self.assertEqual(ws["A53"].value, "Torta Holandesa")
        self.assertIsNone(ws.cell(row=54, column=1).value)
        for r in range(5, 54):
            for c in range(2, 6):
                self.assertIsNone(ws.cell(row=r, column=c).value)

    def test_sem_marca_de_terceiros_e_ano(self):
        gerar_planilha_modelo(
            "buffet_frio", ano=2026, arquivo_saida=self.saida("i.xlsx")
        )
        ws = self.abrir("i.xlsx").active
        self.assertIn("ANO: 2026", ws["D2"].value)
        self.assertEqual(ws["A2"].value, "CONTROLE TEMPERATURA")
        self.assertIsNone(ws["C2"].value)  # célula existe, mas sem marca de terceiros
        self.assertEqual(ws["B3"].value, "Data: ____/____/2026")

    def test_horarios_e_rodape_da_referencia(self):
        gerar_planilha_modelo("buffet_frio", arquivo_saida=self.saida("j.xlsx"))
        ws = self.abrir("j.xlsx").active
        self.assertEqual(ws["B4"].value, "11:00 hs")
        self.assertEqual(ws["C4"].value, "18:00 hs")
        self.assertEqual(ws["D4"].value, "11:00 hs")
        self.assertEqual(ws["E4"].value, "18:00 hs")
        self.assertEqual(ws["A55"].value, "Temperatura Ideal: 10ºC")
        self.assertEqual(ws["D55"].value, "Máximo Exposição: 02 Horas")
        self.assertEqual(ws["A56"].value, "Validade: 10ºC a 21ºC")
        self.assertEqual(ws["D56"].value, "Máximo Exposição: 04 Horas")
        self.assertEqual(ws["A57"].value, "Validade Abaixo: 10ºC")
        self.assertEqual(ws["D57"].value, "Responsável Manhã/Noite: _______________")

    def test_demo_preenchida_com_faixa_de_simulacao(self):
        gerar_planilha_modelo("buffet_frio", demo=True, arquivo_saida=self.saida("k.xlsx"))
        ws = self.abrir("k.xlsx").active
        self.assertEqual(ws["A1"].value, SIMULACAO_AVISO)
        self.assertEqual(ws["A2"].value, "BUFFET FRIO")
        self.assertEqual(ws["A6"].value, "Abóbora")
        self.assertEqual(ws["B6"].value, "11.1")
        self.assertEqual(ws["C6"].value, "10.1")
        self.assertEqual(ws["D6"].value, "15.0")
        self.assertIsNone(ws["E6"].value)
        self.assertEqual(ws.cell(row=54, column=1).value, "Torta Holandesa")
        for i, (_, vals) in enumerate(BUFFET_FRIO_DEMO):
            r = 6 + i
            self.assertEqual(ws.cell(row=r, column=2).value, vals[0], f"linha {r}")


class TesteContrato(BaseTeste):
    def test_modelo_desconhecido_erra_com_lista(self):
        with self.assertRaises(ValueError) as cm:
            gerar_planilha_modelo("nao_existe", arquivo_saida=self.saida("x.xlsx"))
        self.assertIn("controle_diario", str(cm.exception))
        self.assertIn("buffet_frio", str(cm.exception))

    def test_demo_junto_com_dados_reais_erra(self):
        with self.assertRaises(ValueError):
            gerar_planilha_modelo(
                "controle_diario",
                demo=True,
                dados_medicoes={"Camera congelada": ["-15"]},
                arquivo_saida=self.saida("x.xlsx"),
            )

    def test_logo_valida_inserida_no_topo(self):
        try:
            from PIL import Image as PILImage
        except ImportError:
            self.skipTest("Pillow não disponível")
        logo = self.dir / "logo.png"
        PILImage.new("RGB", (240, 90), color=(27, 54, 93)).save(logo)
        gerar_planilha_modelo(
            "controle_diario", logo_path=str(logo), arquivo_saida=self.saida("l.xlsx")
        )
        ws = self.abrir("l.xlsx").active
        self.assertEqual(len(ws._images), 1)
        self.assertEqual(ws._images[0].anchor._from.col, 0)  # ancorada em A1

    def test_logo_invalida_avisa_e_nao_quebra(self):
        with warnings.catch_warnings(record=True) as capturados:
            warnings.simplefilter("always")
            saida = gerar_planilha_modelo(
                "controle_diario", logo_path=self.dir / "nao_existe.png",
                arquivo_saida=self.saida("m.xlsx"),
            )
        self.assertTrue(Path(saida).exists())
        self.assertTrue(any("Aviso ao carregar logo" in str(w.message) for w in capturados))
        self.assertEqual(len(self.abrir("m.xlsx").active._images), 0)

    def test_modelo_novo_registravel(self):
        def _meu_modelo(ctx: ContextoModelo) -> None:
            ctx.ws.title = "Meu Modelo"
            ctx.ws["A1"] = f"MEU MODELO{ctx.empresa_sufixo}"

        registrar_modelo("meu_modelo", _meu_modelo)
        self.assertIn("meu_modelo", listar_modelos())
        saida = gerar_planilha_modelo(
            "meu_modelo", nome_empresa="Teste", arquivo_saida=self.saida("n.xlsx")
        )
        ws = load_workbook(saida).active
        self.assertEqual(ws["A1"].value, "MEU MODELO - TESTE")


if __name__ == "__main__":
    unittest.main()
