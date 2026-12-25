"""Robô mensal dos sócios: lê os arquivos de sócios da Receita e grava docs/socios.

  python socios.py --chaves deputados_chaves.json --detalhes deputados_detalhes.json [--pasta PASTA_COM_ZIPS] [--forcar]
Sem --pasta, baixa da Receita (cerca de 700 MB). Só refaz quando há mês novo."""
import argparse
import base64
import json
import re
import shutil
import sys
import tempfile
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from coletor.socios import linhas, ler_socios, montar

RAIZ = Path(__file__).resolve().parent
SAIDA = RAIZ / "docs/socios"
FONTE = "https://arquivos.receitafederal.gov.br/public.php/webdav/"
COMPARTILHAMENTO = "YggdBLfdninEJX9"          # pasta pública "Inscrições no CNPJ", link oficial em dados.gov.br
PRECISA = [f"Socios{i}" for i in range(10)] + ["Qualificacoes"]


def pedir(url, metodo="GET", **cab):
    aut = base64.b64encode(f"{COMPARTILHAMENTO}:".encode()).decode()
    return urllib.request.urlopen(urllib.request.Request(url, method=metodo, headers={"Authorization": f"Basic {aut}", "User-Agent": "Mozilla/5.0 (robo de transparencia)", **cab}), timeout=300)


def listar(url):
    t = pedir(url, "PROPFIND", Depth="1").read().decode()
    return {h.rstrip("/").split("/")[-1]: int(m.group(1)) if (m := re.search(r"getcontentlength>(\d+)", r)) else 0
            for r in t.split("<d:response>")[1:] for h in re.findall(r"<d:href>([^<]+)", r)[:1]}


def baixar(url, destino, tam):
    for t in range(8):
        ja = destino.stat().st_size if destino.exists() else 0
        if ja == tam:
            return
        try:
            with pedir(url, **({"Range": f"bytes={ja}-"} if ja else {})) as r, destino.open("ab" if ja and r.status == 206 else "wb") as f:
                shutil.copyfileobj(r, f, 1 << 20)
        except Exception as e:  # noqa: BLE001
            print(destino.name, "tentativa", t + 1, e)
            time.sleep(10 * (t + 1))
    if destino.stat().st_size != tam:
        raise SystemExit(f"{destino.name}: baixou {destino.stat().st_size} de {tam} bytes")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chaves", type=Path, required=True)
    ap.add_argument("--detalhes", type=Path, required=True)
    ap.add_argument("--pasta", type=Path)
    ap.add_argument("--mes")
    ap.add_argument("--forcar", action="store_true")
    a = ap.parse_args()
    ant = json.loads((SAIDA / "meta.json").read_text("utf-8")) if (SAIDA / "meta.json").exists() else {}
    pasta, mes = a.pasta, a.mes
    if not pasta:
        for mes in sorted((m for m in listar(FONTE) if re.fullmatch(r"\d{4}-\d\d", m)), reverse=True):
            tam = listar(f"{FONTE}{mes}/")
            if all(f"{n}.zip" in tam for n in PRECISA):
                break
        else:
            raise SystemExit("a Receita não tem nenhum mês completo")
        if mes == ant.get("mes") and not a.forcar:
            print("sem mês novo:", mes)
            return 0
        pasta = Path(tempfile.mkdtemp())
        for n in PRECISA:
            baixar(f"{FONTE}{mes}/{n}.zip", pasta / f"{n}.zip", tam[f"{n}.zip"])
    qualif = {l[0].strip().zfill(2): l[1].strip() for l in linhas(pasta / "Qualificacoes.zip")}
    raizes = {l[0]: l[1] for l in json.loads((RAIZ / "docs/dados/nomes.json").read_text("utf-8"))}
    deps, civis = json.loads(a.chaves.read_text("utf-8"))["deps"], json.loads(a.detalhes.read_text("utf-8"))
    for i, x in deps.items():
        x["nome_civil"] = (civis.get(i) or {}).get("nome_civil") or x.get("nome_civil")
    S, total = ler_socios([pasta / f"Socios{i}.zip" for i in range(10)], raizes)
    if total < 20_000_000 or len(S) < 0.9 * ant.get("com_socios", 0):
        raise SystemExit(f"base incompleta? {total} linhas, {len(S)} CNPJs com sócios; nada foi publicado")
    arq = montar(S, qualif, raizes, deps)
    arq["meta.json"] = {"mes": mes, "gerado_em": datetime.now(timezone.utc).isoformat(timespec="minutes"), "cnpjs": len(raizes), "com_socios": len(S),
                        "com_vinculo": sum(1 for n, o in arq.items() if n[0].isdigit() for x in o.values() if "v" in x), "deputados": len(arq["politicos.json"])}
    if SAIDA.exists():
        shutil.rmtree(SAIDA)
    SAIDA.mkdir(parents=True)
    for n, o in arq.items():
        (SAIDA / n).write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(json.dumps(arq["meta.json"]), total)
    return 0


if __name__ == "__main__":
    sys.exit(main())
