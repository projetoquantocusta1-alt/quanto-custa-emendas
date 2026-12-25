"""Faz os contornos das cidades usados no mapa (rodar só quando mudar a malha). Precisa de shapely >= 2.1.

  python ferramentas/mapas.py PASTA     # PASTA com 11.json, 12.json... (geojs-XX-mun.json de github.com/tbrugz/geodata-br, dados do IBGE, CC0)
Grava docs/mapa/br.json (todas as cidades, simples) e docs/mapa/<uf>.json (mais detalhado): {viewBox, c: {ibge: caminho}, e: {uf: contorno}}.
As divisas são simplificadas juntas, para não abrir buracos entre cidades vizinhas."""
import json
import math
import sys
from pathlib import Path

import shapely
from shapely.geometry import shape

RAIZ = Path(__file__).resolve().parents[1]
LARG = 1000


def caminho(g, x0, y1, esc):
    out = []
    for p in sorted(getattr(g, "geoms", [g]), key=lambda q: -q.area):
        for anel in ([p.exterior, *p.interiors] if not p.is_empty else []):
            pts = [(round((x - x0) * esc), round((y1 - y) * esc)) for x, y in anel.coords]
            pts = [q for i, q in enumerate(pts) if not i or q != pts[i - 1]]
            if len(pts) < 4 and out:
                continue
            s, ant = f"M{pts[0][0]} {pts[0][1]}l", pts[0]
            for q in pts[1:-1] or [(pts[0][0] + 1, pts[0][1] + 1)]:
                s += f"{q[0] - ant[0]} {q[1] - ant[1]} "
                ant = q
            out.append(s.strip().replace(" -", "-") + "z")
    return "".join(out)


def gravar(nome, ids, geos, ufs, tol):
    simples = shapely.coverage_simplify(geos, tol)
    x0, y0, x1, y1 = shapely.total_bounds(simples)
    esc = LARG / (x1 - x0)
    est = {}
    for u in sorted(set(ufs)):
        est[u] = caminho(shapely.union_all([g for g, k in zip(simples, ufs) if k == u], grid_size=1e-9), x0, y1, esc)
    o = {"viewBox": f"0 0 {LARG} {math.ceil((y1 - y0) * esc)}", "c": {i: caminho(g, x0, y1, esc) for i, g in zip(ids, simples)}, "e": est}
    p = RAIZ / "docs/mapa" / f"{nome}.json"
    p.write_text(json.dumps(o, separators=(",", ":")), "utf-8")
    print(nome, len(ids), p.stat().st_size // 1000, "KB")


def main(pasta):
    cid = {c[0]: c for c in json.loads((RAIZ / "dados_fixos/cidades.json").read_text("utf-8"))}
    ids, geos = [], []
    k = math.cos(math.radians(14))
    for f in sorted(Path(pasta).glob("[0-9][0-9].json")):
        for x in json.loads(f.read_text("utf-8-sig"))["features"]:
            i = x["properties"]["id"]
            if i in cid:
                g = shapely.make_valid(shape(x["geometry"]))
                g = shapely.transform(g, lambda a: a * [k, 1])
                if g.geom_type == "GeometryCollection":
                    g = shapely.union_all([q for q in g.geoms if "Polygon" in q.geom_type])
                if i == "3205309":                      # Vitória: sem as ilhas de Trindade e Martim Vaz, a 1.100 km da costa
                    g = shapely.MultiPolygon([q for q in getattr(g, "geoms", [g]) if q.centroid.x < -36 * k])
                ids.append(i)
                geos.append(g)
    ufs = [cid[i][2] for i in ids]
    gravar("br", ids, geos, ufs, 0.03)
    for u in sorted(set(ufs)):
        s = [n for n, x in enumerate(ufs) if x == u]
        gravar(u.lower(), [ids[n] for n in s], [geos[n] for n in s], [u] * len(s), 0.006)


if __name__ == "__main__":
    main(sys.argv[1])
