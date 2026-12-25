"""Robô do Quanto Custa Emendas: baixa o arquivo da CGU, liga aos outros sites e grava docs/dados.

  python atualizar.py --fontes PASTA [--zip ARQUIVO]
PASTA tem as cópias dos outros sites: deputados/, senadores/, devedores/, isencao/ (cada uma com docs/dados dentro)."""
import argparse
import json
import re
import shutil
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from coletor.emendas import Politicos, montar

RAIZ = Path(__file__).resolve().parent
SAIDA = RAIZ / "docs" / "dados"
FONTE = "https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/emendas-parlamentares/EmendasParlamentares.zip"
RESERVA = "https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/UNICO"


def ler(p, padrao=None):
    return json.loads(Path(p).read_text("utf-8")) if Path(p).exists() else padrao


def baixar(destino: Path) -> str:
    erro = None
    for url in (FONTE, RESERVA):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (robo de transparencia)"})
            with urllib.request.urlopen(req, timeout=300) as r, destino.open("wb") as f:
                shutil.copyfileobj(r, f)
                return r.headers.get("Last-Modified", "")
        except Exception as e:  # noqa: BLE001
            erro = e
            print("falhou:", url, e)
    raise SystemExit(f"não consegui baixar o arquivo da CGU: {erro}")


def politicos(fontes: Path) -> Politicos:
    P = Politicos()
    civis = ler(fontes / "deputados/dados_brutos/deputados_detalhes.json", {})
    for casa, chave, pre in (("deputados", "deputados", "d"), ("senadores", "senadores", "s")):
        for arq in sorted((fontes / casa / "docs/dados").glob("20*/resumo.json")):
            for d in ler(arq)[chave]:
                x = civis.get(str(d["id"]), {}) if pre == "d" else {}
                P.add(f"{pre}{d['id']}", "dep" if pre == "d" else "sen", int(arq.parent.name), d["nome"], d.get("partido") or "", d.get("uf") or "", d.get("foto") or "",
                      (x.get("nome_civil"), x.get("nome_eleitoral")))
    if len(P.p) < 1000:
        raise SystemExit(f"só {len(P.p)} políticos nas fontes: faltou baixar os sites dos deputados ou senadores")
    return P


def ligacoes(fontes: Path) -> dict:
    """raiz do CNPJ -> dívida com a União, incentivos fiscais e notas pagas por políticos."""
    L = {}
    d = ler(fontes / "devedores/docs/dados/cruzamento.json")
    e = ler(fontes / "devedores/docs/dados/empresas.json")
    for l in e["linhas"]:
        o = dict(zip(e["campos"], l))
        L.setdefault(o["raiz"], {}).update(divida=o["total"], cobranca=o["cobranca"], negociada=o["negociada"], garantida=o["garantida"], suspensa=o["suspensa"])
    for l in d["linhas"]:
        o = dict(zip(d["campos"], l))
        L.setdefault(o["raiz"], {}).update(divida=o["total"], cobranca=o["cobranca"], negociada=o["negociada"], garantida=o["garantida"], suspensa=o["suspensa"],
                                           **{k: o[k] for k in ("deputados", "senadores", "estaduais", "municipios") if o.get(k)})
    for l in ler(fontes / "isencao/docs/dados/empresas.json"):
        L.setdefault(re.sub(r"\D", "", l[0])[:8], {}).update(incentivo=round(l[3]))
    if len(L) < 10000:
        raise SystemExit(f"só {len(L)} CNPJs nas fontes de dívida e incentivos: faltou baixar algum site")
    return L


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fontes", required=True, type=Path)
    ap.add_argument("--zip", type=Path)
    a = ap.parse_args()
    z, modif = a.zip, ""
    if not z:
        z = a.fontes / "emendas.zip"
        modif = baixar(z)
    hist = ler(a.fontes / "deputados/docs/dados/historico.json")
    S = montar(z, politicos(a.fontes), ler(RAIZ / "dados_fixos/cidades.json"), ligacoes(a.fontes), datetime.now().year)
    r, ant = S["resumo.json"], ler(SAIDA / "resumo.json")
    if ant:   # trava: arquivo incompleto da CGU não substitui o bom
        novo, velho = (sum(o["emp"] for o in x["por_ano"].values()) for x in (r, ant))
        if novo < 0.97 * velho:
            raise SystemExit(f"total caiu de {velho:,} para {novo:,}: arquivo incompleto? nada foi publicado")
    r["fator"] = {str(h["ano"]): h["fator_ipca"] for h in hist["anos"] if h["ano"] in r["anos"]}
    r["ipca_referencia"] = hist["ipca_referencia"]
    dev = ler(a.fontes / "devedores/docs/dados/cruzamento.json")
    S["meta.json"] = {"gerado_em": datetime.now(timezone.utc).isoformat(timespec="minutes"), "arquivo_cgu": modif or (ler(SAIDA / "meta.json", {}) or {}).get("arquivo_cgu", ""),
                      "divida_trimestre": dev["trimestre"], "arquivos": len(S)}
    novos = set(S)
    for p in SAIDA.rglob("*.json"):
        if p.relative_to(SAIDA).as_posix() not in novos:
            p.unlink()
    for nome, obj in S.items():
        p = SAIDA / nome
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(json.dumps(r["conferencia"], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
