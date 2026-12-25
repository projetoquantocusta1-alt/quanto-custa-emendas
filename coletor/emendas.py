"""Emendas parlamentares (CGU / Portal da Transparência): lê o arquivo único e monta as ligações do site.

  político (ou bancada, comissão, relator) -> emenda -> quem recebeu (CNPJ) -> cidade
  CNPJ -> dívida com a União, incentivos fiscais e notas de políticos (outros sites do Quanto Custa)

Regras (explicadas na aba Metodologia):
  * tudo é contado pelo ANO DA EMENDA (os 4 primeiros números do código), não pelo ano do pagamento;
  * "pago" = valor pago no ano + restos a pagar pagos depois;
  * Banco do Brasil e Caixa são só intermediários: não entram nas listas de quem recebeu. Quando a própria emenda diz a
    cidade de destino, o dinheiro que passou pelo banco é ligado a ela;
  * pessoas físicas aparecem só no total.
"""
import re
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

import pandas as pd

from .privacidade import mascarar_cpf_no_texto as mascarar

PRIMEIRO_ANO = 2018
SEM = {"", "SEM INFORMACAO", "NAO INFORMADO", "INVALIDO", "MULTIPLO"}
BANCOS = {"00000000", "00360305"}
TIPOS = [("Transferências Especiais", "pix"), ("Finalidade Definida", "ind"), ("Bancada", "ban"), ("Comissão", "com"), ("Relator", "rel")]
UFS = {"ACRE": "AC", "ALAGOAS": "AL", "AMAPA": "AP", "AMAZONAS": "AM", "BAHIA": "BA", "CEARA": "CE", "DISTRITO FEDERAL": "DF", "ESPIRITO SANTO": "ES",
       "GOIAS": "GO", "MARANHAO": "MA", "MATO GROSSO": "MT", "MATO GROSSO DO SUL": "MS", "MINAS GERAIS": "MG", "PARA": "PA", "PARAIBA": "PB",
       "PARANA": "PR", "PERNAMBUCO": "PE", "PIAUI": "PI", "RIO DE JANEIRO": "RJ", "RIO GRANDE DO NORTE": "RN", "RIO GRANDE DO SUL": "RS",
       "RONDONIA": "RO", "RORAIMA": "RR", "SANTA CATARINA": "SC", "SAO PAULO": "SP", "SERGIPE": "SE", "TOCANTINS": "TO"}


# grafias antigas que a CGU ainda usa
OUTRO_NOME = {("SERIDO", "PB"): "SAO VICENTE DO SERIDO", ("POXOREO", "MT"): "POXOREU", ("ITAPAGE", "CE"): "ITAPAJE", ("TRAJANO DE MORAIS", "RJ"): "TRAJANO DE MORAES"}


def norm(s) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().upper()
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 ]", " ", s.replace("'", ""))).strip()


def dinheiro(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False), errors="coerce").fillna(0.0)


def tipo_curto(t: str) -> str:
    for trecho, curto in TIPOS:
        if trecho in t:
            return curto
    raise ValueError(f"tipo de emenda desconhecido: {t}")   # formato mudou: melhor parar do que somar errado


def grupo(natureza: str, tipo_fav: str, raiz: str) -> str:
    """De que tipo é quem recebeu: banco, cidade, estado, federal, entidade, empresa, pessoa ou outro."""
    n = norm(natureza)
    if raiz in BANCOS:
        return "banco"
    if "FISICA" in norm(tipo_fav) or "PESSOA FISICA" in n:
        return "pessoa"
    if n == "MUNICIPIO" or "MUNICIPAL" in n:
        return "cidade"
    if "ESTADUAL" in n or n.startswith("ESTADO OU"):
        return "estado"
    if "FEDERAL" in n or "UNIDADE GESTORA" in norm(tipo_fav):
        return "federal"
    if "CONSORCIO PUBLICO" in n:
        return "consorcio"
    if re.search(r"ASSOCIACAO|FUNDACAO|ORGANIZACAO|SERVICO SOCIAL|SINDICAL|CONDOMINIO", n):
        return "entidade"
    if re.search(r"SOCIEDADE|EMPRES|COOPERATIVA|CONSORCIO DE|CARTORIO|PRODUTOR|FUNDO DE INVEST", n):
        return "empresa"
    return "outro"


ACENTOS = {"Municipio": "Município", "Saude": "Saúde", "Associacao": "Associação", "Fundacao": "Fundação", "Educacao": "Educação", "Assistencia": "Assistência",
           "Servicos": "Serviços", "Servico": "Serviço", "Industria": "Indústria", "Comercio": "Comércio", "Construcao": "Construção",
           "Construcoes": "Construções", "Sao": "São", "Joao": "João", "Medicos": "Médicos", "Maquinas": "Máquinas", "Veiculos": "Veículos", "Beneficencia": "Beneficência",
           "Misericordia": "Misericórdia", "Policia": "Polícia", "Ciencia": "Ciência", "Cancer": "Câncer", "Goias": "Goiás", "Para": "Pará", "Ceara": "Ceará", "Parana": "Paraná",
           "Paraiba": "Paraíba", "Maranhao": "Maranhão", "Rondonia": "Rondônia", "Amapa": "Amapá", "Piaui": "Piauí", "Brasilia": "Brasília", "Cooperacao": "Cooperação", "Cientifico": "Científico", "Tecnologico": "Tecnológico", "Cientificos": "Científicos", "Tecnologicos": "Tecnológicos",
           "Automoveis": "Automóveis", "Instituicao": "Instituição", "Uniao": "União", "Antonio": "Antônio", "Pro": "Pró"}
MINUSCULAS = {"Da", "De", "Do", "Das", "Dos", "E", "Em", "O", "A", "Ao", "No", "Na", "Com"}


def bonito(s: str) -> str:
    """'MUNICIPIO DE SAO JOAO' -> 'Município de São João' (o arquivo vem em maiúsculas e sem acento)."""
    if not s.isupper():
        return s
    p = s.title().replace("'S", "'s").split()
    return " ".join(x.lower() if i and x in MINUSCULAS else ACENTOS.get(x, x) if x != "Para" or (i and p[i - 1] in ("Do", "Estado")) else x.lower() for i, x in enumerate(p))


def frase(s: str) -> str:
    return s[:1].upper() + s[1:].lower() if s.isupper() else s


def ler(zip_path: Path, nome: str) -> pd.DataFrame:
    z = zipfile.ZipFile(zip_path)
    return pd.read_csv(z.open(f"EmendasParlamentares{nome}.csv"), sep=";", encoding="latin-1", dtype=str, keep_default_na=False).rename(columns=str.strip)


# ------------------------------------------------------------------ político de cada emenda
class Politicos:
    """Liga o nome do autor ao deputado ou senador, pelo nome E pelo ano: a emenda do ano X é de quem estava no cargo em X-1 (ou X).
    Com o mesmo nome e o mesmo período, decide o estado para onde
    vai a maior parte das emendas; se nem assim der para saber, não liga a nenhum."""

    def __init__(self):
        self.p, self.nomes = {}, defaultdict(set)

    def add(self, pid, casa, ano, nome, partido, uf, foto, extras=()):
        o = self.p.setdefault(pid, {"casa": casa, "anos": set(), "ult": 0})
        o["anos"].add(ano)
        if ano >= o["ult"]:
            o.update(ult=ano, nome=nome, partido=partido, uf=uf, foto=foto)
        for n in (nome, *extras):
            if n:
                self.nomes[norm(n)].add(pid)

    def achar(self, nomes, anos, uf=None):
        cand = set().union(*(self.nomes.get(norm(n), set()) for n in nomes)) if nomes else set()
        notas = sorted(((sum((a - 1 in self.p[c]["anos"]) * 2 + (a in self.p[c]["anos"]) for a in anos) * 2 + (self.p[c]["uf"] == uf), c) for c in cand), reverse=True)
        if not notas or notas[0][0] <= 1 or (len(notas) > 1 and notas[0][0] == notas[1][0]):
            return None
        return notas[0][1]


def montar(zip_path, politicos: Politicos, cidades: list, cruz: dict, hoje_ano: int) -> dict:
    """Devolve {caminho do arquivo: conteúdo} de tudo o que o site usa."""
    E, F = ler(zip_path, ""), ler(zip_path, "_PorFavorecido")
    E["ano"], F["ano"] = pd.to_numeric(E["Ano da Emenda"], errors="coerce"), pd.to_numeric(F["Código da Emenda"].str[:4], errors="coerce")
    F["v"] = dinheiro(F["Valor Recebido"])
    sem_cod = F[F.ano.isna() & (F["Ano/Mês"].str[:4].astype(int, errors="ignore").astype(str) >= str(PRIMEIRO_ANO))].v.sum()
    E, F = E[E.ano >= PRIMEIRO_ANO].copy(), F[F.ano >= PRIMEIRO_ANO].copy()
    E["ano"], F["ano"] = E.ano.astype(int), F.ano.astype(int)
    anos = list(range(PRIMEIRO_ANO, max(int(E.ano.max()), PRIMEIRO_ANO) + 1))
    ia = {a: i for i, a in enumerate(anos)}
    # linha sem código (emendas antigas): ganha um código próprio "2018-sem-código-N", para não se misturar com outra
    E["cod"] = [c if re.match(r"\d{12}$", c) else f"{y}-sem-código-{i}" for i, (c, y) in enumerate(zip(E["Código da Emenda"], E.ano))]
    F["cod"] = F["Código da Emenda"]
    E["t"] = E["Tipo de Emenda"].map({t: tipo_curto(t) for t in E["Tipo de Emenda"].unique()})
    for c, o in (("emp", "Valor Empenhado"), ("liq", "Valor Liquidado"), ("pg", "Valor Pago"), ("rp", "Valor Restos A Pagar Pagos"), ("rc", "Valor Restos A Pagar Cancelados")):
        E[c] = dinheiro(E[o])
    E["pago"] = E.pg + E.rp
    vetor = lambda: [0.0] * len(anos)  # noqa: E731
    arred = lambda L: [round(x) for x in L]  # noqa: E731

    # ---- cidades
    nomes_c = {}
    pop, nome_c, uf_c = {}, {}, {}
    for ib, nome, uf, p in cidades:
        nomes_c[(norm(nome), uf)] = ib
        pop[ib], nome_c[ib], uf_c[ib] = p, nome, uf
    junto = {(k[0].replace(" ", ""), k[1]): v for k, v in nomes_c.items()}
    for _, r in E[["Localidade de aplicação do recurso", "Código Município IBGE"]].drop_duplicates().iterrows():   # grafias da CGU
        m = re.match(r"(.+) - ([A-Z]{2})$", r.iloc[0])
        if m and r.iloc[1] in pop:
            nomes_c.setdefault((norm(m[1]), m[2]), r.iloc[1])

    def cidade(nome, uf):
        n = norm(nome)
        n = OUTRO_NOME.get((n, uf), n)
        return None if n in SEM else nomes_c.get((n, uf)) or junto.get((n.replace(" ", ""), uf))

    # ---- autores
    E["autor"], E["ca"] = E["Nome do Autor da Emenda"], E["Código do Autor da Emenda"]
    sem_autor = E.autor.map(norm).isin(SEM)
    limpo = lambda s: re.sub(r"^DEP\.? ", "", re.split(r"\s*\(EX-PARL", s)[0]).strip()  # noqa: E731
    E["base"] = E.autor.map(limpo)
    E["subst"] = E.autor.str.contains("(EX-PARL", regex=False)
    chave_autor, A = {}, {}
    for (ca, sub, nome_sub), g in E[~sem_autor].assign(ns=E.base.where(E.subst, "")).groupby(["ca", "subst", "ns"]):
        t = g.t.iloc[0]
        nomes = list(g.sort_values("ano").base.unique())
        ufs = g.UF.map(norm).map(UFS).dropna()
        pid = politicos.achar(nomes, sorted(g.ano.unique()), ufs.mode().iloc[0] if len(ufs) else None) if t in ("ind", "pix") else None
        aid = pid or {"ind": "x", "pix": "x", "ban": "b", "com": "c", "rel": "r"}[t] + re.sub(r"\W", "", ca) + ("s" if sub else "")
        o = A.setdefault(aid, {"id": aid, "nome": politicos.p[pid]["nome"] if pid else bonito(nomes[-1]),
                               "casa": politicos.p[pid]["casa"] if pid else {"ban": "ban", "com": "com", "rel": "rel"}.get(t, "?"),
                               "emp": vetor(), "pago": vetor(), "pix": vetor(), "n": vetor(), "func": defaultdict(lambda: [0.0, 0.0]),
                               "em": [], "cid": defaultdict(vetor), "rec": defaultdict(vetor), "pixp": [], "conv": []})
        if pid:
            o.update({k: politicos.p[pid][k] for k in ("partido", "uf", "foto")})
        for i in g.index:
            chave_autor[i] = aid
    E["aid"] = pd.Series(chave_autor).reindex(E.index)
    cod_aid = E[E.aid.notna()].drop_duplicates("cod").set_index("cod").aid.to_dict()

    # ---- pagamentos
    F["doc"] = F["Código do Favorecido"].str.replace(r"\D", "", regex=True)
    pj = F["Tipo Favorecido"].eq("Pessoa Jurídica") & F.doc.str.len().eq(14)
    F["raiz"] = F.doc.str[:8].where(pj, "")
    par = F[["Natureza Jurídica", "Tipo Favorecido"]].drop_duplicates()
    mapa = {(a, b): grupo(a, b, "") for a, b in par.itertuples(index=False)}
    F["g"] = [("banco" if r in BANCOS else mapa[(a, b)]) for a, b, r in zip(F["Natureza Jurídica"], F["Tipo Favorecido"], F.raiz)]
    par = F[["Município Favorecido", "UF Favorecido"]].drop_duplicates()
    mapa_c = {(a, b): cidade(a, b) for a, b in par.itertuples(index=False)}
    F["ib"] = [mapa_c[k] for k in zip(F["Município Favorecido"], F["UF Favorecido"])]
    sem_cid = F[F.g.eq("cidade") & F.ib.isna()].v.sum()

    por_ano = {a: {"emp": 0.0, "liq": 0.0, "pago": 0.0, "canc": 0.0, "n": 0, "tipo": {}, "func": {}, "grupo": {}, "uf": {}, "sem_autor": 0.0} for a in anos}
    for a, g in E.groupby("ano"):
        o = por_ano[a]
        o.update(emp=g.emp.sum(), liq=g.liq.sum(), pago=g.pago.sum(), canc=g.rc.sum(), n=int(g.cod.nunique()), sem_autor=g[g.aid.isna()].emp.sum())
        o["tipo"] = {t: [round(x.emp.sum()), round(x.pago.sum()), int(x.cod.nunique())] for t, x in g.groupby("t")}
        o["func"] = {f: [round(x.emp.sum()), round(x.pago.sum())] for f, x in g.groupby("Nome Função")}
    for (a, gr), v in F.groupby(["ano", "g"]).v.sum().items():
        por_ano[a]["grupo"][gr] = round(v)
    for (a, uf), v in F[~F.g.eq("banco") & F["UF Favorecido"].isin(UFS.values())].groupby(["ano", "UF Favorecido"]).v.sum().items():
        por_ano[a]["uf"][uf] = round(v)
    for o in por_ano.values():
        for k in ("emp", "liq", "pago", "canc", "sem_autor"):
            o[k] = round(o[k])

    # ---- cidade declarada na própria emenda (para o dinheiro que passou pelo banco)
    dest = {}
    for cod, loc, ib in zip(E.cod, E["Localidade de aplicação do recurso"], E["Código Município IBGE"]):
        if re.search(r" - [A-Z]{2}$", loc) and ib in pop:
            dest[cod] = ib

    C = defaultdict(lambda: {"pub": vetor(), "banco": vetor(), "out": vetor(), "aut": defaultdict(vetor), "rec": defaultdict(vetor), "func": defaultdict(vetor), "pix": [], "conv": []})
    func_cod = E.drop_duplicates("cod").set_index("cod")["Nome Função"].to_dict()
    R = defaultdict(lambda: {"anos": vetor(), "n": 0, "cn": defaultdict(float), "nome": {}, "g": "", "ib": None, "uf": "", "aut": defaultdict(vetor),
                             "em": defaultdict(float), "func": defaultdict(float), "mes": defaultdict(float), "nat": ""})
    pg_em = defaultdict(list)
    ag = F.groupby(["cod", "ano", "raiz", "doc", "Favorecido", "Natureza Jurídica", "g", "ib", "UF Favorecido"], dropna=False).v.agg(["sum", "size"]).reset_index()
    for cod, ano, rz, doc, nome, nat, g, ib, uf, v, n in ag.itertuples(index=False):
        i, aid = ia[ano], cod_aid.get(cod)
        ib = ib if isinstance(ib, str) else None
        if g == "banco":
            c = dest.get(cod)
            if c:
                C[c]["banco"][i] += v
                C[c]["func"][func_cod.get(cod, "Sem informação")][i] += v
                if aid:
                    C[c]["aut"][aid][i] += v
                    A[aid]["cid"][c][i] += v
            pg_em[cod].append((rz, v))
            continue
        if not rz or g == "pessoa":
            pg_em[cod].append(("", v))
            continue
        o = R[rz]
        o["anos"][i] += v
        o["n"] += int(n)
        o["cn"][doc] += v
        o["nome"][doc] = nome
        o["g"], o["nat"], o["ib"], o["uf"] = (g, nat, ib, uf) if (not o["g"] or doc[8:12] == "0001") else (o["g"], o["nat"], o["ib"], o["uf"])
        o["em"][cod] += v
        o["func"][func_cod.get(cod, "Sem informação")] += v
        pg_em[cod].append((rz, v))
        if aid:
            o["aut"][aid][i] += v
            A[aid]["rec"][rz][i] += v
        if ib:
            if g == "cidade":
                C[ib]["pub"][i] += v
                C[ib]["func"][func_cod.get(cod, "Sem informação")][i] += v
                if aid:
                    C[ib]["aut"][aid][i] += v
                    A[aid]["cid"][ib][i] += v
            else:
                C[ib]["out"][i] += v
            C[ib]["rec"][rz][i] += v
    for rz, am, v in F[F.raiz.ne("") & ~F.g.isin(["banco", "pessoa"])].groupby(["raiz", "Ano/Mês"]).v.sum().reset_index().itertuples(index=False):
        R[rz]["mes"][am] += v

    # ---- Pix (transferências especiais): plano de trabalho, com o que a cidade disse que ia fazer
    X = ler(zip_path, "_PlanodeTrabalhoTransferenciasEspeciais")
    X["v"] = dinheiro(X["Valor"])
    raiz_ib = {rz: o["ib"] for rz, o in R.items()}
    situ, pix_r = defaultdict(lambda: [0, 0.0]), defaultdict(list)
    for cod, doc, benef, uf, obj, v, sit in X[["Emenda Parlamentar", "CNPJ do Beneficiário", "Beneficiário", "UF do Beneficiário", "Detalhamento do Objeto", "v", "Situação do Plano de Trabalho"]].itertuples(index=False):
        a = pd.to_numeric(cod[:4], errors="coerce")
        if a not in ia:
            continue
        d = re.sub(r"\D", "", doc)
        ib = cidade(re.sub(r"^(MUNICIPIO|PREFEITURA MUNICIPAL|PREFEITURA|PREF MUN) (D[EOA]S? )?", "", norm(benef)), uf) or (raiz_ib.get(d[:8]) if R.get(d[:8], {}).get("g") == "cidade" else None)
        obj, sit = mascarar(re.sub(r"\s+", " ", obj).strip())[:260], frase(sit) if "ADPF" not in sit else "Plano antigo (anterior à regra do STF)"
        situ[sit][0] += 1
        situ[sit][1] += v
        aid = cod_aid.get(cod, "")
        if aid:
            A[aid]["pixp"].append([cod, bonito(benef), ib or "", obj, round(v), sit, d[:8]])
        if ib:
            C[ib]["pix"].append([cod, aid, obj, round(v), sit])
        pix_r[d[:8]].append([cod, aid, obj, round(v), sit])

    # ---- convênios (só com código da emenda)
    K = ler(zip_path, "_Convenios")
    K["v"] = dinheiro(K["Valor Convênio"])
    for cod, loc, conven, obj, num, v, data in K[["Código da Emenda", "Localidade do gasto", "Convenente", "Objeto Convênio", "Número Convênio", "v", "Data Publicação Convênio"]].itertuples(index=False):
        a = pd.to_numeric(cod[:4], errors="coerce")
        if a not in ia:
            continue
        m = re.match(r"(.+) - ([A-Z]{2})$", loc)
        ib, aid = cidade(m[1], m[2]) if m else None, cod_aid.get(cod, "")
        obj = frase(mascarar(re.sub(r"\s+", " ", obj).strip())[:240])
        if ib:
            C[ib]["conv"].append([cod, aid, obj, round(v), num, bonito(mascarar(conven))])
        if aid:
            A[aid]["conv"].append([cod, bonito(mascarar(conven)), ib or "", obj, round(v), num])

    # ================================================================ arquivos
    S = {}
    nome_r = {rz: bonito(mascarar(o["nome"].get(rz + "0001" + rz, "") or o["nome"][max(o["cn"], key=lambda d: (d[8:12] == "0001", o["cn"][d]))])) for rz, o in R.items()}
    lig = lambda rz: cruz.get(rz) or {}  # noqa: E731
    lista_r = sorted(R, key=lambda r: -sum(R[r]["anos"]))
    rec_linha = lambda rz, L: [rz, nome_r[rz], R[rz]["g"], R[rz]["ib"] or "", arred(L)]  # noqa: E731

    # emenda por emenda, dentro da ficha do autor
    for i, cod, ano, t, f, ac, loc, emp, liq, pago, canc in E[E.aid.notna()][["aid", "cod", "ano", "t", "Nome Função", "Nome Ação", "Localidade de aplicação do recurso", "emp", "liq", "pago", "rc"]].itertuples(index=False):
        o, k = A[i], ia[ano]
        o["emp"][k] += emp
        o["pago"][k] += pago
        o["n"][k] += 1
        if t == "pix":
            o["pix"][k] += emp
        o["func"][f][0] += emp
        o["func"][f][1] += pago
        somas = defaultdict(float)
        for rz, v in pg_em.get(cod, []):
            somas[rz] += v
        top = sorted(somas.items(), key=lambda x: -x[1])
        o["em"].append([cod, t, f, frase(ac), loc, round(emp), round(liq), round(pago), round(canc),
                        [[rz, nome_r.get(rz) or ("Banco público (intermediário)" if rz in BANCOS else "Pessoas físicas e outros"), round(v)] for rz, v in top[:12]], len(top)])
    linhas_a = []
    for aid, o in sorted(A.items(), key=lambda x: (-sum(x[1]["emp"]), x[0])):
        linhas_a.append([aid, o["nome"], o["casa"], o.get("partido", ""), o.get("uf", ""), o.get("foto", ""), arred(o["emp"]), arred(o["pago"]), arred(o["pix"]), [int(x) for x in o["n"]], len(o["cid"]), len(o["rec"])])
        rec = sorted(o["rec"].items(), key=lambda x: (-sum(x[1]), x[0]))
        S[f"a/{aid}.json"] = {
            "id": aid, "func": {f: [round(a), round(b)] for f, (a, b) in sorted(o["func"].items(), key=lambda x: -x[1][0])},
            "em": sorted(o["em"], key=lambda x: (-int(x[0][:4]), -x[5])),
            "cid": [[c, nome_c[c], uf_c[c], arred(L)] for c, L in sorted(o["cid"].items(), key=lambda x: (-sum(x[1]), x[0]))],
            "rec": [rec_linha(rz, L) for rz, L in rec[:300]], "nrec": len(rec),
            "pix": sorted(o["pixp"], key=lambda x: (-int(x[0][:4]), -x[4], x[0], x[3]))[:600], "npix": len(o["pixp"]),
            "conv": sorted(o["conv"], key=lambda x: (-int(x[0][:4]), -x[4], x[5]))[:300], "nconv": len(o["conv"])}
    S["autores.json"] = {"campos": ["id", "nome", "casa", "partido", "uf", "foto", "emp", "pago", "pix", "n", "ncid", "nrec"], "linhas": linhas_a}

    # quem recebeu: ranking, índice de nomes e perfil de cada CNPJ
    S["recebedores.json"] = {"campos": ["raiz", "nome", "grupo", "ibge", "uf", "anos", "npol", "divida", "cobranca", "incentivo"], "total": len(R),
                             "linhas": [[rz, nome_r[rz], R[rz]["g"], R[rz]["ib"] or "", R[rz]["uf"], arred(R[rz]["anos"]), len(R[rz]["aut"]),
                                         lig(rz).get("divida", 0), lig(rz).get("cobranca", 0), lig(rz).get("incentivo", 0)]
                                        for rz in sorted(set(lista_r[:4000]) | {r for g in ("empresa", "entidade") for r in [x for x in lista_r if R[x]["g"] == g][:4000]}, key=lista_r.index if len(lista_r) < 2000 else {r: i for i, r in enumerate(lista_r)}.get)]}
    S["nomes.json"] = [[rz, nome_r[rz], R[rz]["uf"], R[rz]["g"], round(sum(R[rz]["anos"]))] for rz in lista_r]
    fatias = defaultdict(dict)
    nome_a = {a: [o["nome"], o["casa"], o.get("partido", ""), o.get("uf", "")] for a, o in A.items()}
    for rz in lista_r:
        o = R[rz]
        em = sorted(o["em"].items(), key=lambda x: (-x[1], x[0]))
        aut = sorted(o["aut"].items(), key=lambda x: (-sum(x[1]), x[0]))
        p = pix_r.get(rz, [])
        fatias[rz[-3:]][rz] = {
            "nome": nome_r[rz], "g": o["g"], "nat": o["nat"], "ib": o["ib"] or "", "cid": nome_c.get(o["ib"], ""), "uf": o["uf"], "n": o["n"], "anos": arred(o["anos"]),
            "cnpjs": [[d, bonito(mascarar(o["nome"][d])), round(v)] for d, v in sorted(o["cn"].items(), key=lambda x: (-x[1], x[0]))[:30]], "ncnpj": len(o["cn"]),
            "aut": [[a, *nome_a[a], arred(L)] for a, L in aut[:60]], "naut": len(aut),
            "em": [[c, cod_aid.get(c, ""), func_cod.get(c, ""), round(v)] for c, v in em[:80]], "nem": len(em),
            "func": {f: round(v) for f, v in sorted(o["func"].items(), key=lambda x: -x[1])}, "mes": {m: round(v) for m, v in sorted(o["mes"].items())},
            "pix": sorted(p, key=lambda x: (-int(x[0][:4]), -x[3], x[0], x[2]))[:60], "npix": len(p), "lig": lig(rz)}
    for f, d in fatias.items():
        S[f"r/{f}.json"] = d

    # cidades
    lin = []
    for ib in sorted(pop):
        o = C.get(ib)
        if not o:
            lin.append([ib, nome_c[ib], uf_c[ib], pop[ib], vetor(), vetor(), vetor(), 0])
            continue
        lin.append([ib, nome_c[ib], uf_c[ib], pop[ib], arred(o["pub"]), arred(o["banco"]), arred(o["out"]), len(o["aut"])])
        aut, rec = sorted(o["aut"].items(), key=lambda x: (-sum(x[1]), x[0])), sorted(o["rec"].items(), key=lambda x: (-sum(x[1]), x[0]))
        S[f"c/{ib}.json"] = {
            "aut": [[a, *nome_a[a], arred(L)] for a, L in aut], "rec": [rec_linha(rz, L) for rz, L in rec[:100]], "nrec": len(rec),
            "func": {f: arred(L) for f, L in sorted(o["func"].items(), key=lambda x: -sum(x[1]))},
            "pix": sorted(o["pix"], key=lambda x: (-int(x[0][:4]), -x[3], x[0], x[2]))[:200], "npix": len(o["pix"]),
            "conv": sorted(o["conv"], key=lambda x: (-int(x[0][:4]), -x[3], x[4]))[:100], "nconv": len(o["conv"])}
    S["cidades.json"] = {"campos": ["ibge", "nome", "uf", "pop", "pub", "banco", "out", "naut"], "linhas": lin}
    pop_uf = defaultdict(int)
    for ib in pop:
        pop_uf[uf_c[ib]] += pop[ib]
    S["resumo.json"] = {"anos": anos, "por_ano": por_ano, "pop_uf": pop_uf, "pix_situacao": {k: [n, round(v)] for k, (n, v) in sorted(situ.items(), key=lambda x: -x[1][1])},
                        "conferencia": {"pago_sem_codigo": round(sem_cod), "prefeitura_sem_cidade": round(sem_cid), "banco_ligado_a_cidade": round(sum(sum(o["banco"]) for o in C.values())),
                                        "autores": len(A), "politicos_ligados": sum(a[0] in "ds" for a in A), "recebedores": len(R),
                                        "individuais_ligadas": round(E[E.aid.fillna("").str[:1].isin(["d", "s"])].emp.sum() / max(E[E.t.isin(["ind", "pix"])].emp.sum(), 1), 4)}}
    return S
