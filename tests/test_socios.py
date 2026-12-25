"""Sócios: a mesma pessoa só com nome e CPF parcial iguais; nada de CPF nem nome de menor no site."""
import sys
import zipfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from coletor.socios import ler_socios, montar  # noqa: E402

Q = {"49": "Sócio-Administrador", "16": "Presidente"}
R = {"11111111": "Empresa A", "22222222": "Empresa B", "33333333": "Associação C", "44444444": "Sem sócio"}


def soc(rz, tipo, nome, doc, q="49", faixa="5", rep=""):
    return [rz, tipo, nome, doc, q, "20200131", "", "***000000**", rep, "00", faixa]


def fazer(*L):
    S = {}
    for l in L:
        S.setdefault(l[0], []).append(l)
    return montar(S, Q, R, {"7": {"cpf6": "123456", "nome": "Fulana", "nome_civil": "Fulana de Souza"}})


def test_socio_em_comum_precisa_de_nome_e_cpf_iguais():
    A = fazer(soc("11111111", "2", "JOSE DA SILVA", "***111222**"), soc("22222222", "2", "JOSE DA SILVA", "***111222**"), soc("33333333", "2", "JOSE DA SILVA", "***999888**"))
    assert A["111.json"]["11111111"]["v"] == [["22222222", "Empresa B", [0]]]
    assert "v" not in A["333.json"]["33333333"]


def test_empresa_socia_liga_nos_dois_sentidos():
    for doc in ("22222222", "22222222000191"):
        A = fazer(soc("11111111", "1", "EMPRESA B", doc))
        assert A["111.json"]["11111111"]["s"][0][4] == "22222222"
        assert A["222.json"]["22222222"]["p"] == [["11111111", "Empresa A"]]


def test_deputado_so_com_nome_completo_e_cpf():
    A = fazer(soc("11111111", "2", "FULANA DE SOUZA", "***123456**"), soc("22222222", "2", "FULANA DE SOUZA", "***654321**"), soc("33333333", "2", "FULANA LIMA", "***123456**"))
    assert A["politicos.json"] == {"d7": [["11111111", "Empresa A", "Sócio-Administrador", "2020-01-31"]]}


def test_sem_cpf_e_sem_nome_de_menor():
    A = fazer(soc("11111111", "2", "CRIANCA DA SILVA", "***111222**", faixa="1", rep="MAE DA SILVA"), soc("22222222", "2", "CRIANCA DA SILVA", "***111222**", faixa="2"))
    assert "CRIANCA" not in str(A) and "MAE" not in str(A) and "111222" not in str(A) and "v" not in A["111.json"]["11111111"]
    assert A["444.json"]["44444444"] == {"s": []}


def test_formato_novo_da_receita_para_tudo(tmp_path):
    with zipfile.ZipFile(tmp_path / "s.zip", "w") as z:
        z.writestr("x.csv", '"11111111";"2";"A"\n')
    with pytest.raises(SystemExit):
        ler_socios([tmp_path / "s.zip"], R)
