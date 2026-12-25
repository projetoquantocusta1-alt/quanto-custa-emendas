"""Quadro de sócios e dirigentes (Receita Federal) de quem recebeu emenda, e as vinculações entre eles.

Regras:
- Duas empresas só têm "sócio em comum" quando nome E os 6 números do CPF que a Receita mostra são iguais (ou o mesmo CNPJ sócio).
- Deputado só é apontado como sócio com nome completo e os 6 números do CPF iguais. Senador: o CPF não é público, não conferimos.
- O CPF, nem parcial, é gravado. Sócio com até 20 anos aparece sem nome (pode ser menor de idade) e não entra em vinculação.
"""
import csv
import io
import re
import unicodedata
import zipfile
from collections import defaultdict

from coletor.privacidade import mascarar_cpf_no_texto

MAX_VINC = 40


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().upper()
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z ]", " ", s)).strip()


def data(s):
    return f"{s[:4]}-{s[4:6]}-{s[6:]}" if re.fullmatch(r"(1[89]|20)\d{6}", s or "") else ""


def linhas(arq):
    with zipfile.ZipFile(arq) as z:
        nomes = [n for n in z.namelist() if not n.endswith("/")]
        if len(nomes) != 1:
            raise SystemExit(f"{arq}: esperava 1 arquivo dentro do zip")
        with z.open(nomes[0]) as f:
            yield from csv.reader((x.replace("\0", "") for x in io.TextIOWrapper(f, "latin-1", newline="")), delimiter=";")


def ler_socios(arquivos, raizes):
    """raiz -> [linha da Receita]. As 11 colunas são conferidas: se o formato mudar, para."""
    S, total = defaultdict(list), 0
    for arq in arquivos:
        for l in linhas(arq):
            total += 1
            if len(l) != 11:
                raise SystemExit(f"{arq}: {len(l)} colunas, esperava 11 (o formato da Receita mudou?)")
            if l[0] in raizes:
                S[l[0]].append(l)
    return S, total


def montar(S, qualif, raizes, deps):
    """raizes: {raiz: nome}; deps: {id: {cpf6, nome, nome_civil}}. Devolve {arquivo: conteúdo}."""
    por_cpf = defaultdict(list)
    for i, x in deps.items():
        c = re.sub(r"\D", "", x.get("cpf6") or "")
        if len(c) == 6:
            por_cpf[c].append((i, {norm(n) for n in (x.get("nome_civil"), x.get("nome")) if n}))
    onde, ficha, pol = defaultdict(set), {}, defaultdict(list)
    for rz in raizes:
        L, vistos = [], set()
        for l in S.get(rz, []):
            tipo, nome, doc, q, desde, rep, faixa = l[1].strip(), l[2].strip(), re.sub(r"\D", "", l[3]), l[4].strip(), data(l[5]), l[8].strip(), l[10].strip()
            cargo = qualif.get(q.zfill(2), "") or qualif.get(q, "")
            chave, dep, jovem = None, "", tipo == "2" and faixa in ("1", "2")
            if tipo == "1" and len(doc) in (8, 14):          # a Receita mostra só a raiz (8 números)
                chave = "pj" + doc[:8]
            elif tipo == "2" and len(doc) == 6 and norm(nome) and not jovem:
                chave = f"{norm(nome)}|{doc}"
                dep = next((i for i, ns in por_cpf.get(doc, []) if norm(nome) in ns), "")
            if (chave or nome, cargo) in vistos:
                continue
            vistos.add((chave or nome, cargo))
            if chave:
                onde[chave].add(rz)
            if dep:
                pol[f"d{dep}"].append([rz, cargo, desde])
            L.append(({"1": "pj", "2": "pf"}.get(tipo, "ex"), "" if jovem else mascarar_cpf_no_texto(nome), cargo, desde, doc[:8] if chave and tipo == "1" else "", f"d{dep}" if dep else "",
                      "" if jovem or rep.startswith("*") else mascarar_cpf_no_texto(rep), chave))
        L.sort(key=lambda x: (x[5] == "", x[3] or "9", x[1]))
        ficha[rz] = L
    arq = defaultdict(dict)
    for rz, L in ficha.items():
        V = defaultdict(list)
        for k, x in enumerate(L):
            for o in onde.get(x[7], ()) if x[7] else ():
                if o != rz:
                    V[o].append(k)
        socia = sorted(onde.get("pj" + rz, set()) - {rz})                         # este CNPJ é sócio de outros que receberam
        vinc = sorted(V.items(), key=lambda t: (-len(t[1]), t[0]))
        o = {"s": [list(x[:7]) for x in L]}
        if vinc:
            o["v"], o["nv"] = [[r, raizes[r], ks] for r, ks in vinc[:MAX_VINC]], len(vinc)
        if socia:
            o["p"], o["np"] = [[r, raizes[r]] for r in socia[:MAX_VINC]], len(socia)
        arq[f"{rz[-3:]}.json"][rz] = o
    arq["politicos.json"] = {i: [[r, raizes[r], c, d] for r, c, d in sorted(set(map(tuple, L)))] for i, L in pol.items()}
    return dict(arq)
