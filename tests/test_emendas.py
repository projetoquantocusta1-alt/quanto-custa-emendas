"""Casos que já deram (ou dariam) número errado."""
import io
import sys
import zipfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from coletor.emendas import Politicos, bonito, dinheiro, grupo, montar, norm, tipo_curto  # noqa: E402

E_CAB = ["Código da Emenda", "Ano da Emenda", "Tipo de Emenda", "Código do Autor da Emenda", "Nome do Autor da Emenda", "Localidade de aplicação do recurso", "Código Município IBGE", "UF",
         "Nome Função", "Nome Ação", "Valor Empenhado", "Valor Liquidado", "Valor Pago", "Valor Restos A Pagar Pagos", "Valor Restos A Pagar Cancelados"]
F_CAB = ["Código da Emenda", "Ano/Mês", "Código do Favorecido", "Favorecido", "Natureza Jurídica", "Tipo Favorecido", "UF Favorecido", "Município Favorecido", "Valor Recebido"]
X_CAB = ["Emenda Parlamentar", "CNPJ do Beneficiário", "Beneficiário", "UF do Beneficiário", "Detalhamento do Objeto", "Valor", "Situação do Plano de Trabalho"]
K_CAB = ["Código da Emenda", "Localidade do gasto", "Convenente", "Objeto Convênio", "Número Convênio", "Valor Convênio", "Data Publicação Convênio"]
IND, PIX = "Emenda Individual - Transferências com Finalidade Definida", "Emenda Individual - Transferências Especiais"
CID = [["2300101", "Abaiara", "CE", 10000], ["5200050", "Abadia de Goiás", "GO", 9000]]


def arquivo(tmp_path, E, F, X=(), K=()):
    z = zipfile.ZipFile(tmp_path / "e.zip", "w")
    for nome, cab, L in (("", E_CAB, E), ("_PorFavorecido", F_CAB, F), ("_PlanodeTrabalhoTransferenciasEspeciais", X_CAB, X), ("_Convenios", K_CAB, K)):
        b = io.StringIO()
        b.write("\n".join(";".join(f'"{c}"' for c in l) for l in [cab, *L]))
        z.writestr(f"EmendasParlamentares{nome}.csv", b.getvalue().encode("latin-1"))
    z.close()
    return tmp_path / "e.zip"


def base(tmp_path):
    P = Politicos()
    P.add("d1", "dep", 2024, "Fulana Souza", "AB", "CE", "")
    E = [["202500010001", "2025", IND, "11", "FULANA SOUZA", "MÚLTIPLO", "Sem informação", "CEARÁ", "Saúde", "AÇÃO X", "100,00", "0,00", "60,00", "20,00", "0,00"],
         ["202400010002", "2024", IND, "11", "FULANA SOUZA", "ABAIARA - CE", "2300101", "CEARÁ", "Saúde", "AÇÃO X", "50,00", "0,00", "50,00", "0,00", "0,00"],
         ["Sem informação", "2018", IND, "S/I", "Sem informação", "Nacional", "Sem informação", "Sem informação", "Saúde", "AÇÃO X", "7,00", "0,00", "0,00", "0,00", "0,00"]]
    F = [["202500010001", "202503", "07411531000116", "MUNICIPIO DE ABAIARA", "Município", "Pessoa Jurídica", "CE", "ABAIARA", "30,00"],
         ["202500010001", "202503", "11111111000191", "EMPRESA BOA LTDA", "Sociedade Empresária Limitada", "Pessoa Jurídica", "CE", "ABAIARA", "40,00"],
         ["202500010001", "202504", "11111111000272", "EMPRESA BOA LTDA FILIAL", "Sociedade Empresária Limitada", "Pessoa Jurídica", "GO", "ABADIA DE GOIAS", "10,00"],
         ["202400010002", "202405", "00000000000191", "BANCO DO BRASIL SA", "Sociedade de Economia Mista", "Pessoa Jurídica", "DF", "BRASÍLIA", "50,00"],
         ["202500010001", "202505", "***.123.456-**", "JOSE PESSOA FISICA", "Sem informação", "Pessoa Fisica", "CE", "ABAIARA", "5,00"]]
    X = [["202500010001", "07411531000116", "MUNICIPIO DE ABAIARA", "CE", "Reforma, contato CPF 123.456.789-09", "30,00", "Aprovado"]]
    return montar(arquivo(tmp_path, E, F, X), P, CID, {"11111111": {"divida": 9}}, 2026)


def test_ligacoes_e_totais(tmp_path):
    S = base(tmp_path)
    r = S["resumo.json"]["por_ano"]
    assert (r[2025]["emp"], r[2025]["pago"], r[2018]["sem_autor"]) == (100, 80, 7)
    a = S["a/d1.json"]
    i25, i24 = 2025 - 2018, 2024 - 2018
    assert a["cid"][0][:3] == ["2300101", "Abaiara", "CE"] and a["cid"][0][3][i25] == 30 and a["cid"][0][3][i24] == 50
    c = S["c/2300101.json"]
    assert c["aut"][0][0] == "d1" and c["aut"][0][5][i25] == 30          # cidade -> político
    e = S["r/111.json"]["11111111"]
    assert e["anos"][i25] == 50 and e["ncnpj"] == 2 and e["lig"]["divida"] == 9 and e["cid"] == "Abaiara"   # matriz + filial


def test_banco_e_so_intermediario_e_pessoa_fisica_nao_aparece(tmp_path):
    S = base(tmp_path)
    assert {l[0] for l in S["nomes.json"]} == {"07411531", "11111111"}
    assert "JOSE" not in str(S).upper()
    lin = {l[0]: l for l in S["cidades.json"]["linhas"]}["2300101"]
    assert sum(lin[4]) == 30 and sum(lin[5]) == 50 and sum(lin[6]) == 40   # prefeitura, pelo banco, empresas de lá


def test_cpf_no_objeto_sai_mascarado(tmp_path):
    assert "123.456.789" not in str(base(tmp_path))


def test_mesmo_nome_decide_pelo_ano_e_pelo_estado():
    P = Politicos()
    P.add("d1", "dep", 2018, "Pedro Chaves", "X", "GO", "")
    P.add("s2", "sen", 2018, "Pedro Chaves", "Y", "MS", "")
    assert P.achar(["PEDRO CHAVES"], [2019], "MS") == "s2" and P.achar(["PEDRO CHAVES"], [2019], "GO") == "d1"
    assert P.achar(["PEDRO CHAVES"], [2019]) is None and P.achar(["PEDRO CHAVES"], [2025], "GO") is None


def test_tipos_e_grupos():
    assert (tipo_curto(PIX), tipo_curto(IND)) == ("pix", "ind")
    with pytest.raises(ValueError):
        tipo_curto("Emenda Nova")
    assert grupo("Sociedade de Economia Mista", "Pessoa Jurídica", "00000000") == "banco"
    assert grupo("Fundo Público da Administração Direta Municipal", "Pessoa Jurídica", "1") == "cidade"
    assert grupo("Órgão Público do Poder Executivo Estadual ou do Distrito Federal", "Pessoa Jurídica", "1") == "estado"
    assert grupo("Autarquia Federal", "Pessoa Jurídica", "1") == "federal"
    assert grupo("Associação Privada", "Pessoa Jurídica", "1") == "entidade"
    assert bonito("MUNICIPIO DE SAO JOAO DO PARA") == "Município de São João do Pará" and norm("D'Ávila  ") == "DAVILA"
    import pandas as pd
    assert dinheiro(pd.Series(["1.234,50", "-2,00", ""])).tolist() == [1234.5, -2, 0]
