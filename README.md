# Quanto Custa — Emendas parlamentares

Quem mandou cada emenda, para qual cidade foi e quem recebeu (CNPJ), com o objeto das emendas Pix e as ligações com dívida
com a União e incentivos fiscais. Site: https://quantocustaum.com/quanto-custa-emendas/

- **Fonte:** arquivo único de emendas da CGU (Portal da Transparência), desde 2018.
- **Robô:** `atualizar.yml`, toda terça. `coletor/emendas.py` faz as contas e as ligações; `atualizar.py` baixa e grava `docs/dados`.
- **Regras e limites:** no topo de `coletor/emendas.py` e na aba Metodologia do site.
- **Testes:** `python -m pytest -q`.

Dados: `resumo.json` (totais por ano), `autores.json` e `a/<id>.json` (político), `recebedores.json`, `nomes.json` e `r/<3 últimos
números da raiz>.json` (CNPJ), `cidades.json` e `c/<ibge>.json` (cidade). Listas por ano seguem a ordem de `resumo.anos`.

**Sócios:** `socios.yml` (quartas, só quando a Receita publica mês novo) roda `socios.py` e grava `docs/socios`: `<3 últimos números da raiz>.json`
(`s` sócios, `v` CNPJs com sócio em comum, `p` CNPJs de que é sócio) e `politicos.json`. Regras no topo de `coletor/socios.py`.
**Mapa:** contornos em `docs/mapa`, feitos uma vez por `ferramentas/mapas.py`.
