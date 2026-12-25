/* Quanto Custa — Emendas parlamentares */
(() => {
"use strict";
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const R0 = "https://quantocustaum.com/";
const E = { r: null, pag: "inicio", ano: "", graf: {}, lim: {}, ord: { p: ["emp", -1], r: ["v", -1], c: ["v", -1], u: ["hab", -1] }, cache: {} };
const nf = (v, d = 0) => (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const brl = (v) => (v < 0 ? "−" : "") + "R$ " + nf(Math.abs(v || 0));
const curto = (v) => { const a = Math.abs(v || 0), s = v < 0 ? "−R$ " : "R$ ";
  if (a >= 1e9) return s + nf(a / 1e9, a >= 1e11 ? 0 : 1) + " bi";
  if (a >= 999_500) return s + nf(a / 1e6, 1) + " mi";
  if (a >= 1e3) return s + nf(a / 1e3) + " mil";
  return brl(v); };
const extenso = (v) => { for (const [b, um, n] of [[1e9, "bilhão", "bilhões"], [1e6, "milhão", "milhões"]]) if (v >= b) { const x = v / b; return `≈ ${x.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${x < 2 ? um : n} de reais`; } return ""; };
const pct = (v, d = 0) => (isFinite(v) ? nf(v, d) + "%" : "—");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lisa = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const slug = (s) => lisa(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const soma = (a) => a.reduce((s, x) => s + (x || 0), 0);
const cel = () => innerWidth < 600;
const getJSON = async (u) => { const r = await fetch("dados/" + u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
const pega = (u) => (E.cache[u] ??= getJSON(u).catch((e) => { delete E.cache[u]; throw e; }));
const obj = (o) => o.linhas.map((l) => Object.fromEntries(o.campos.map((c, i) => [c, l[i]])));

const TIPO = { ind: "Individual, com destino definido", pix: "Individual, emenda Pix", ban: "Bancada do estado", com: "Comissão", rel: "Relator (orçamento secreto)" };
const TCOR = { ind: "#2463A6", pix: "#D69A32", ban: "#16865D", com: "#6D5BA8", rel: "#A4282B" };
const CASA = { dep: "Deputado(a) federal", sen: "Senador(a)", ban: "Bancada estadual", com: "Comissão do Congresso", rel: "Relator do orçamento", "?": "Parlamentar" };
const GRUPO = { cidade: "Prefeitura ou órgão municipal", estado: "Governo estadual", federal: "Órgão federal", consorcio: "Consórcio público", entidade: "Entidade sem fins lucrativos", empresa: "Empresa", outro: "Outro", banco: "Banco público (só repassa)", pessoa: "Pessoas físicas" };
const UF_NOME = { AC: "Acre", AL: "Alagoas", AM: "Amazonas", AP: "Amapá", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MG: "Minas Gerais", MS: "Mato Grosso do Sul", MT: "Mato Grosso", PA: "Pará", PB: "Paraíba", PE: "Pernambuco", PI: "Piauí", PR: "Paraná", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RO: "Rondônia", RR: "Roraima", RS: "Rio Grande do Sul", SC: "Santa Catarina", SE: "Sergipe", SP: "São Paulo", TO: "Tocantins" };

// ---------------------------------------------------------------- ano e inflação (valem para o site inteiro)
const ipca = () => $("#f-ipca").checked;
const F = (a) => (ipca() ? E.r.fator[a] || 1 : 1);
const V = (L) => (E.ano ? (L[E.r.anos.indexOf(+E.ano)] || 0) * F(E.ano) : L.reduce((s, x, i) => s + x * F(E.r.anos[i]), 0));   // vetor por ano -> valor no filtro
const serie = (L) => L.map((x, i) => x * F(E.r.anos[i]));
const deCod = (cod) => +cod.slice(0, 4), noAno = (cod) => !E.ano || deCod(cod) === +E.ano;
const anosSel = () => (E.ano ? [+E.ano] : E.r.anos);
const rotAno = () => (E.ano ? `de ${E.ano}` : `de ${E.r.anos[0]} a ${E.r.anos.at(-1)}`);
const RA = (f) => soma(anosSel().map((a) => f(E.r.por_ano[a]) * F(a)));   // resumo -> valor no filtro
const cobreBanco = () => !E.ano || +E.ano <= 2024;
const avisoBanco = (oq) => (cobreBanco() ? `<b>Atenção ao comparar:</b> até 2024, a maior parte do dinheiro da Saúde aparece nos dados da CGU em nome do <b>Banco do Brasil</b>, que é <b>apenas intermediário</b>: ele repassa às prefeituras, estados e entidades. Quando a emenda não diz a cidade, o destino final não está no arquivo. Por isso ${oq} até 2024 ${/^os|^as/.test(oq) ? "são" : "é"} menor do que o real. De 2025 em diante, o destino aparece. <button class="link-dep" data-ir="metodo">Entenda</button>` : "");

function kpis(el, L) { (typeof el === "string" ? $(el) : el).innerHTML = L.filter(Boolean).map(([r, v, o, c]) => `<div class="kpi ${c || ""}"><div class="rot">${r}</div><div class="val num">${v}</div><div class="obs">${o || ""}</div></div>`).join(""); }
function grafico(id, cfg) { E.graf[id]?.destroy(); const el = $("#" + id); if (el && window.Chart) E.graf[id] = new Chart(el, cfg); }
const eixo = () => ({ beginAtZero: true, ticks: { callback: (v) => curto(v), maxTicksLimit: cel() ? 4 : 6 } });
const dica = { callbacks: { label: (c) => `${c.dataset.label}: ${curto(c.parsed.y)}` } };
const barrasAno = (id, sets, clique) => grafico(id, { type: "bar", data: { labels: E.r.anos, datasets: sets.map(([label, data, c]) => ({ label, data: serie(data), backgroundColor: E.r.anos.map((a) => (E.ano && +E.ano !== a ? c + "66" : c)), borderRadius: 3 })) },
  options: { maintainAspectRatio: false, scales: { y: eixo(), x: { grid: { display: false } } }, plugins: { legend: { display: sets.length > 1, position: "bottom", labels: { generateLabels: (ch) => sets.map(([text, , c], i) => ({ text, fillStyle: c, strokeStyle: c, datasetIndex: i, hidden: !ch.isDatasetVisible(i) })) } }, tooltip: dica }, onClick: clique ? (_, el) => el[0] && mudaAno(String(E.r.anos[el[0].index])) : undefined } });
const area = (f) => ({ "Múltiplo": "Mais de uma área", "Encargos especiais": "Emendas Pix e encargos especiais" }[f] || f);
const barras = (L, total) => { const mx = Math.max(...L.map((x) => x.v), 1); return L.map((x) => `<div class="barra-l"><div class="t"><span>${x.h || esc(x.n)}</span><b>${curto(x.v)}${total ? ` <small class="sub">${pct((100 * x.v) / total, 1)}</small>` : ""}</b></div><div class="b"><i style="width:${(100 * x.v) / mx}%;background:${x.c || "#2463A6"}${x.v2 != null ? "55" : ""}"></i>${x.v2 != null ? `<i style="width:${(100 * x.v2) / mx}%;background:${x.c || "#2463A6"}"></i>` : ""}</div></div>`).join("") || '<p class="dica">Sem registros neste ano.</p>'; };

// cidades ainda sem página própria no Quanto Custa: o link vai para a página das prefeituras do estado
const SEM_PAGINA = new Set("1502756 1506401 1600105 1702158 1713957 2404002 2701506 4104709 4108908 4118808 5106273".split(" "));
const urlCidade = (c) => (SEM_PAGINA.has(c.ibge) ? `${R0}quanto-custa-municipios/?uf=${c.uf.toLowerCase()}` : `${R0}cidades/${c.uf.toLowerCase()}/${slug(c.nome)}/`);

// ---------------------------------------------------------------- ligações entre perfis
const lkA = (id, nome, extra = "") => (id ? `<a class="link-dep" href="#politico-${esc(id)}">${esc(nome)}</a>${extra}` : esc(nome || "Autor não informado"));
const lkR = (rz, nome) => (/^\d{8}$/.test(rz) && !["00000000", "00360305"].includes(rz) ? `<a class="link-dep" href="#cnpj-${rz}">${esc(nome)}</a>` : esc(nome));
const lkC = (ib, nome) => (ib ? `<a class="link-dep" href="#cidade-${ib}">${esc(nome)}</a>` : esc(nome));
const sig = (p, u) => [p, u].filter(Boolean).join("-");
const cnpjF = (d) => d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
const etqs = (r) => (r.divida ? `<span class="etq div">deve ${curto(r.divida)} à União</span>` : "") + (r.incentivo ? `<span class="etq inc">incentivo fiscal: ${curto(r.incentivo)}</span>` : "");
async function autores() { if (!E.aut) { E.aut = obj(await pega("autores.json")); E.autId = new Map(E.aut.map((a) => [a.id, a])); } return E.aut; }
async function cidades() { if (!E.cid) { E.cid = obj(await pega("cidades.json")); E.cidId = new Map(E.cid.map((c) => [c.ibge, c])); } return E.cid; }
async function recebedores() { return (E.rec ??= obj(await pega("recebedores.json"))); }
const vCid = (c) => V(c.pub) + V(c.banco);

// ---------------------------------------------------------------- tabelas
function tabela(k, cols, L, linha, rodape) {
  const [c, d] = E.ord[k], n = (E.lim[k] ??= 50);
  L.sort((a, b) => (typeof a[c] === "string" ? a[c].localeCompare(b[c], "pt-BR") : (a[c] || 0) - (b[c] || 0)) * d);
  $(`#${k}-tab`).innerHTML = `<thead><tr>${cols.map(([id, r, num, cl]) => `<th class="${num ? "num" : ""} ${cl || ""} ${id ? "ordena" : ""}${id === c ? " ativo" : ""}" ${id ? `data-ord="${id}" data-tab="${k}" tabindex="0"` : ""}>${r}${id === c ? (d < 0 ? " ▾" : " ▴") : ""}</th>`).join("")}</tr></thead><tbody>${L.slice(0, n).map(linha).join("") || `<tr><td colspan="${cols.length}">Nada encontrado com esses filtros.</td></tr>`}</tbody>${rodape ? `<tfoot>${rodape}</tfoot>` : ""}`;
  const m = $(`#${k}-mais`); if (m) m.hidden = L.length <= n;
}
const opcoes = (el, vals, rot = (x) => x) => { if (el.options.length < 2) el.insertAdjacentHTML("beforeend", vals.map((v) => `<option value="${esc(v)}">${esc(rot(v))}</option>`).join("")); };
const UFS = Object.keys(UF_NOME).sort((a, b) => UF_NOME[a].localeCompare(UF_NOME[b], "pt-BR"));

// ---------------------------------------------------------------- páginas
let animando = 0;
function contar(el, v) { const id = ++animando, t0 = performance.now(); if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = brl(v); return; }
  (function p(t) { if (id !== animando) return; const k = Math.max(0, Math.min(1, (t - t0) / 900)); el.textContent = brl(v * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(p); })(t0); }
async function rInicio() {
  poeMapa("inicio"); rMapa().catch(erroMapa);
  const emp = RA((o) => o.emp), pago = RA((o) => o.pago), G = (g) => RA((o) => o.grupo[g] || 0), ult = E.r.anos.at(-1);
  $("#i-rot").textContent = `Reservado para emendas ${rotAno()}`; contar($("#i-total"), emp); $("#i-ext").textContent = extenso(emp);
  $("#i-nota").textContent = `Desse valor, ${curto(pago)} (${pct((100 * pago) / emp)}) já foram pagos. ${ipca() ? "Valores de hoje, corrigidos pela inflação." : "Valores da época, sem correção."}${!E.ano || +E.ano === ult ? ` O ano de ${ult} ainda pode mudar.` : ""}`;
  kpis("#i-kpis", [["Emendas", nf(soma(anosSel().map((a) => E.r.por_ano[a].n))), "registros com valor reservado"], ["Pago a prefeituras", curto(G("cidade")), "e órgãos municipais"], ["Pago a empresas", curto(G("empresa")), "contratadas diretamente"], ["Pago a entidades", curto(G("entidade")), "associações, fundações, hospitais"],
    G("banco") > 1e9 && ["Passou pelo Banco do Brasil", curto(G("banco")), 'só intermediário · <button class="link-dep" data-ir="metodo">entenda</button>']]);
  const L = (k) => E.r.anos.map((a) => E.r.por_ano[a][k]);
  barrasAno("g-anos", [["Reservado", L("emp"), "#8FB0D3"], ["Pago", L("pago"), "#2463A6"]], true);
  $("#i-tipos").innerHTML = barras(Object.keys(TIPO).map((t) => ({ n: TIPO[t], v: RA((o) => (o.tipo[t] || [0])[0]), c: TCOR[t] })).filter((x) => x.v), emp);
  const [A, R] = await Promise.all([autores(), recebedores()]);
  $("#i-pol").innerHTML = A.filter((a) => "ds".includes(a.id[0])).map((a) => [a, V(a.emp)]).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([a, v]) => `<li><span>${lkA(a.id, a.nome)}<span class="s">${esc(sig(a.partido, a.uf))} · ${CASA[a.casa]}</span></span><span class="v">${curto(v)}</span></li>`).join("");
  $("#i-rec").innerHTML = R.filter((r) => r.grupo === "empresa" || r.grupo === "entidade").map((r) => [r, V(r.anos)]).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([r, v]) => `<li><span>${lkR(r.raiz, r.nome)}<span class="s">${GRUPO[r.grupo]}${r.uf ? " · " + esc(r.uf) : ""}</span>${etqs(r)}</span><span class="v">${curto(v)}</span></li>`).join("");
}
async function rPoliticos() {
  const A = await autores(), q = lisa($("#p-q").value.trim()), casa = $("#p-casa").value, uf = $("#p-uf").value, pt = $("#p-part").value;
  opcoes($("#p-uf"), UFS, (u) => UF_NOME[u]); opcoes($("#p-part"), [...new Set(A.map((a) => a.partido).filter(Boolean))].sort());
  const L = A.filter((a) => (!q || lisa(a.nome).includes(q)) && (!casa || (casa === "ds" ? ["dep", "sen", "?"].includes(a.casa) : a.casa === casa)) && (!uf || a.uf === uf) && (!pt || a.partido === pt))
    .map((a) => ({ id: a.id, nome: a.nome, s: sig(a.partido, a.uf), casa: a.casa, emp: V(a.emp), pago: V(a.pago), pix: V(a.pix), n: E.ano ? a.n[E.r.anos.indexOf(+E.ano)] : soma(a.n) })).filter((a) => a.emp || a.pago);
  const T = (k) => soma(L.map((a) => a[k]));
  kpis("#p-kpis", [["Autores na lista", nf(L.length), `emendas ${rotAno()}`], ["Reservado", curto(T("emp")), `${nf(T("n"))} emendas`], ["Pago", curto(T("pago")), `${pct((100 * T("pago")) / T("emp"))} do reservado`], ["Em emendas Pix", curto(T("pix")), `${pct((100 * T("pix")) / T("emp"))} do reservado`]]);
  tabela("p", [["nome", "Autor"], ["emp", "Reservado", 1], ["pago", "Pago", 1], ["pix", "Em Pix", 1, "esc-cel"], ["n", "Emendas", 1, "esc-cel"]], L, (a) => `<tr><td class="quebra">${lkA(a.id, a.nome)}<span class="sub seg">${esc(a.s)}${a.s ? " · " : ""}${CASA[a.casa]}</span></td><td class="num"><b>${curto(a.emp)}</b></td><td class="num">${curto(a.pago)}</td><td class="num esc-cel">${a.pix ? curto(a.pix) : "—"}</td><td class="num esc-cel">${nf(a.n)}</td></tr>`);
}
async function rRecebeu() {
  const R = await recebedores(); await cidades();
  $("#r-aviso").innerHTML = `<b>Leia antes:</b> receber emenda não é irregular. Aqui estão os CNPJs que receberam direto do governo federal; se a prefeitura recebeu e contratou uma empresa, só a prefeitura aparece.${cobreBanco() ? " Até 2024, boa parte do dinheiro da Saúde aparece em nome do Banco do Brasil, que é apenas intermediário e por isso fica fora desta lista." : ""}`;
  opcoes($("#r-uf"), UFS, (u) => UF_NOME[u]);
  if (!$("#r-g").options.length) $("#r-g").innerHTML = `<option value="pv">Empresas e entidades</option><option value="">Todos os tipos</option>` + ["empresa", "entidade", "cidade", "estado", "consorcio", "federal"].map((g) => `<option value="${g}">${GRUPO[g]}</option>`).join("");
  const q = lisa($("#r-q").value.trim()), qd = q.replace(/\D/g, ""), g = $("#r-g").value, uf = $("#r-uf").value, dv = $("#r-div").checked;
  let base = R, extra = "";
  if (q.length >= 3) { const no = new Set(R.map((r) => r.raiz)), N = await pega("nomes.json"); if (q !== lisa($("#r-q").value.trim())) return;
    base = R.concat(N.filter((n) => !no.has(n[0]) && (lisa(n[1]).includes(q) || (qd.length >= 5 && n[0].startsWith(qd.slice(0, 8))))).slice(0, 300).map(([raiz, nome, u, gr, t]) => ({ raiz, nome, uf: u, grupo: gr, ibge: "", tot: t, npol: 0 }))); if (E.ano) extra = " Para quem está fora dos maiores, abra o perfil para ver o valor do ano."; }
  const L = base.filter((r) => (!q || lisa(r.nome).includes(q) || (qd.length >= 5 && r.raiz.startsWith(qd.slice(0, 8)))) && (!g || qd.length >= 8 || (g === "pv" ? r.grupo === "empresa" || r.grupo === "entidade" : r.grupo === g)) && (!uf || r.uf === uf) && (!dv || r.divida))
    .map((r) => ({ ...r, fora: !r.anos, v: r.anos ? V(r.anos) : r.tot })).filter((r) => r.v);
  const T = soma(L.filter((r) => !r.fora).map((r) => r.v)), D = L.filter((r) => r.divida);
  kpis("#r-kpis", [["CNPJs na lista", nf(L.length), `emendas ${rotAno()}`], ["Receberam", curto(T), "soma da lista"], ["Devem à União", nf(D.length), `receberam ${curto(soma(D.map((r) => r.v)))}`, "kpi-alerta"], ["Têm incentivo fiscal", nf(L.filter((r) => r.incentivo).length), "deixam de pagar impostos"]]);
  tabela("r", [["nome", "Quem recebeu"], ["v", "Recebeu", 1], ["divida", "Deve à União", 1, "esc-cel"], ["incentivo", "Incentivos fiscais", 1, "esc-cel"], ["npol", "Autores", 1, "esc-cel"]], L, (r) => { const c = E.cidId.get(r.ibge);
    return `<tr><td class="quebra">${lkR(r.raiz, r.nome)}<span class="sub seg">${GRUPO[r.grupo]}${c ? ` · ${esc(c.nome)}-${c.uf}` : r.uf ? " · " + esc(r.uf) : ""}</span></td><td class="num"><b>${curto(r.v)}</b>${r.fora ? '<span class="sub seg">todos os anos, valor da época</span>' : ""}</td><td class="num esc-cel${r.divida ? " neg" : ""}">${r.divida ? curto(r.divida) : "—"}</td><td class="num esc-cel">${r.incentivo ? curto(r.incentivo) : "—"}</td><td class="num esc-cel">${r.npol || "—"}</td></tr>`; });
  $("#r-nota").textContent = `A lista traz os maiores de cada tipo; a busca por nome ou CNPJ alcança todos os ${nf(E.r.conferencia.recebedores)} que receberam.${extra} A dívida é a do último trimestre da PGFN e pode estar parcelada, com garantia ou suspensa.`;
}
const FAIXA = [null, [0, 1e4], [1e4, 5e4], [5e4, 2e5], [2e5, 1e9]];
async function rCidades() {
  const C = await cidades(), q = lisa($("#c-q").value.trim()), uf = $("#c-uf").value, fx = FAIXA[$("#c-pop").value];
  $("#c-aviso").innerHTML = avisoBanco("o total das cidades"); $("#c-aviso").hidden = !cobreBanco(); opcoes($("#c-uf"), UFS, (u) => UF_NOME[u]);
  const L = C.filter((c) => (!q || lisa(c.nome).includes(q)) && (!uf || c.uf === uf) && (!fx || (c.pop > fx[0] && c.pop <= fx[1]))).map((c) => { const v = vCid(c); return { ...c, v, hab: c.pop ? v / c.pop : 0 }; });
  tabela("c", [["nome", "Cidade"], ["v", "Recebeu", 1], ["hab", "Por habitante", 1], ["naut", "Autores", 1, "esc-cel"], ["pop", "Habitantes", 1, "esc-cel"]], L, (c) => `<tr><td class="quebra">${lkC(c.ibge, c.nome)}<span class="sub seg">${UF_NOME[c.uf]}</span></td><td class="num"><b>${c.v ? curto(c.v) : "—"}</b></td><td class="num">${brl(c.hab)}</td><td class="num esc-cel">${nf(c.naut)}</td><td class="num esc-cel">${nf(c.pop)}</td></tr>`);
}
const UF_ROT = { AC: [58, 228], AL: [626, 240, 583, 233], AP: [336, 62], AM: [150, 150], BA: [500, 290], CE: [538, 160], DF: [446, 318, 409, 330], ES: [556, 404, 520, 392], GO: [370, 352], MA: [446, 168], MT: [282, 282], MS: [302, 412], MG: [452, 374], PA: [330, 140], PB: [626, 192, 590, 193], PR: [352, 478], PE: [626, 216, 572, 213], PI: [482, 196], RJ: [520, 452, 492, 433], RN: [626, 168, 585, 174], RS: [314, 584], RO: [168, 254], RR: [188, 56], SC: [364, 530], SP: [400, 446], SE: [626, 264, 573, 247], TO: [402, 228] };
// ---------------------------------------------------------------- mapa: estados ou cidades, do mais claro (menos) ao mais escuro (mais)
const TONS = ["#dbe8f5", "#b3cde6", "#82abd3", "#5185bb", "#2a609c", "#123d6d"];
const MP = { modo: "uf", uf: "", med: "v", n: 0 };
const valUF = () => UFS.map((u) => { const v = RA((o) => o.uf[u] || 0); return { id: u, uf: u, nome: UF_NOME[u], v, hab: v / E.r.pop_uf[u] }; });
function faixas(vs) {   // 6 grupos com a mesma quantidade de lugares; a legenda mostra os valores de cada tom
  const s = vs.filter((v) => v > 0).sort((a, b) => a - b), c = [1, 2, 3, 4, 5].map((k) => s[Math.min(s.length - 1, Math.floor((k * s.length) / 6))]);
  return { c, mn: s[0], mx: s.at(-1), tom: (v) => (v > 0 ? c.filter((x) => v >= x).length : -1) };
}
async function rMapa() {
  const n = ++MP.n, cidade = MP.modo === "cid", [C, G] = await Promise.all([cidades(), cidade ? (E.cache["mapa" + MP.uf] ??= fetch(`mapa/${(MP.uf || "br").toLowerCase()}.json`).then((x) => { if (!x.ok) throw new Error("mapa"); return x.json(); }).catch((e) => { delete E.cache["mapa" + MP.uf]; throw e; })) : null]);
  if (n !== MP.n) return;
  const L = cidade ? C.filter((c) => !MP.uf || c.uf === MP.uf).map((c) => { const v = vCid(c); return { id: c.ibge, uf: c.uf, nome: c.nome, v, hab: c.pop ? v / c.pop : 0 }; }) : valUF();
  const m = MP.med, f = faixas(L.map((x) => x[m])), fmt = m === "hab" ? brl : curto, por = new Map(L.map((x) => [x.id, x])), cor = (x) => (x && x[m] > 0 ? TONS[f.tom(x[m])] : "#eceff3");
  const dica = (x) => (x ? `${x.nome}${cidade ? "-" + x.uf : ""}: ${x.v > 0 ? `${curto(x.v)} · ${brl(x.hab)} por habitante` : "nada registrado"}` : "");
  $$("[data-mapa]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mapa === (cidade ? "cid" : "uf"))); $$("[data-med]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.med === m));
  const B = window.MAPA_BR;
  $("#mp-svg").innerHTML = cidade
    ? `<svg viewBox="${G.viewBox}" class="cid" role="img" aria-label="Mapa das cidades por valor recebido">${Object.entries(G.c).map(([i, d]) => `<path d="${d}" data-cid="${i}" style="fill:${cor(por.get(i))}"/>`).join("")}${MP.uf ? "" : Object.values(G.e).map((d) => `<path d="${d}" class="div"/>`).join("")}</svg>`
    : `<svg viewBox="${B.viewBox}" role="img" aria-label="Mapa dos estados por valor recebido">${UFS.map((u) => `<path d="${B.ufs[u][1]}" data-est="${u}" tabindex="0" role="button" aria-label="${esc(dica(por.get(u)))}" style="fill:${cor(por.get(u))}"/>`).join("")}${UFS.map((u) => { const p = UF_ROT[u]; return p.length > 2 ? `<line x1="${p[0] - 6}" y1="${p[1] - 4}" x2="${p[2]}" y2="${p[3]}" class="uf-linha"/>` : ""; }).join("")}${UFS.map((u) => { const p = UF_ROT[u], esc_ = p.length === 2 && f.tom(por.get(u)[m]) > 2; return `<text x="${p[0]}" y="${p[1]}" data-est="${u}" class="uf-rot${p.length > 2 ? " fora" : ""}${esc_ ? " claro" : ""}">${u}</text>`; }).join("")}</svg>`;
  const lim = [f.mn, ...f.c, f.mx], zero = L.some((x) => !(x[m] > 0));
  $("#mp-leg").innerHTML = MP.uf === "DF" && cidade ? "" : `${zero ? '<span><i style="background:#eceff3"></i>nada registrado</span>' : ""}${TONS.map((c, k) => `<span><i style="background:${c}"></i>${fmt(lim[k])} a ${fmt(lim[k + 1])}</span>`).join("")}`;
  const padrao = cidade ? matchMedia("(hover: hover)").matches ? "Passe o mouse para ver o valor. Clique na cidade para abrir o perfil." : "Toque na cidade para ver o valor e quem mandou." : "Toque num estado para ver as cidades dele."; $("#mp-dica").textContent = padrao;
  const ver = (e) => { const x = e.target.closest?.("[data-cid],[data-est]"); $("#mp-dica").textContent = x ? dica(por.get(x.dataset.cid || x.dataset.est)) || padrao : padrao; };
  $("#mp-svg").onpointermove = ver; $("#mp-svg").onpointerleave = () => ($("#mp-dica").textContent = padrao);
  const top = [...L].sort((a, b) => b[m] - a[m]).slice(0, 10), est = MP.uf ? valUF().find((x) => x.id === MP.uf) : null, tot = soma(L.map((x) => x.v));
  $("#mp-painel").innerHTML = `<div class="uf-cab"><small>Emendas ${rotAno()} · ${ipca() ? "valores de hoje" : "valores da época"}</small><h3>${MP.uf ? UF_NOME[MP.uf] : cidade ? "Todas as cidades" : "Brasil"}</h3></div>
    ${est ? `<p>Quem fica no estado recebeu <b>${curto(est.v)}</b> (${brl(est.hab)} por habitante). Desse valor, <b>${curto(tot)}</b> foram para prefeituras.</p>` : cidade ? `<p>As prefeituras receberam <b>${curto(tot)}</b>.</p>` : `<p>Conta tudo o que foi pago a quem tem endereço no estado: governo estadual, prefeituras, entidades e empresas.</p>`}
    <h4>${cidade ? "Cidades" : "Estados"} que mais receberam${m === "hab" ? " por habitante" : ""}</h4><ol class="top-lista">${top.filter((x) => x[m] > 0).map((x) => `<li><span>${cidade ? lkC(x.id, x.nome) : `<button class="link-dep" type="button" data-est="${x.id}">${x.nome}</button>`}<span class="s">${cidade && !MP.uf ? x.uf + " · " : ""}${m === "hab" ? curto(x.v) + " no total" : brl(x.hab) + " por habitante"}</span></span><span class="v">${fmt(x[m])}</span></li>`).join("")}</ol>
    <div class="uf-links">${MP.uf ? `<button class="btn-sec" type="button" data-mapa="uf">← Voltar ao Brasil</button><button class="btn-sec" type="button" data-uf="${MP.uf}">Lista completa das cidades →</button>` : ""}</div>`;
  $("#mp-nota").innerHTML = `${cobreBanco() ? "Até 2024, boa parte da Saúde passou pelo Banco do Brasil, só intermediário, e o destino não aparece: os valores reais são maiores. " : ""}${m === "hab" ? "Lugares com poucos habitantes tendem a ter valor alto por habitante. " : "Lugares com mais gente tendem a receber mais. "}${cidade ? "Cidades criadas há pouco tempo podem não ter contorno no mapa, mas estão na lista. Contornos: IBGE." : ""}`;
}
function rEstados() {
  poeMapa("estados"); rMapa().catch(erroMapa); $("#u-aviso").innerHTML = avisoBanco("o total dos estados"); $("#u-aviso").hidden = !cobreBanco();
  const L = valUF();
  tabela("u", [["nome", "Estado"], ["v", "Recebeu", 1], ["hab", cel() ? "Por hab." : "Por habitante", 1]], L, (x) => `<tr><td><button class="link-dep" data-uf="${x.uf}">${x.nome}</button></td><td class="num"><b>${curto(x.v)}</b></td><td class="num">${brl(x.hab)}</td></tr>`);
}
const poeMapa = (p) => $(`[data-lugar-mapa="${p}"]`).append($("#bloco-mapa"));
const erroMapa = (e) => { console.error(e); $("#mp-dica").textContent = "O mapa não carregou. Atualize a página para tentar de novo."; };
function rAreas() {
  const fs = [...new Set(E.r.anos.flatMap((a) => Object.keys(E.r.por_ano[a].func)))], val = (f, i) => RA((o) => (o.func[f] || [0, 0])[i]);
  const L = fs.map((f) => ({ n: area(f), f, v: val(f, 0), v2: val(f, 1) })).filter((x) => x.v).sort((a, b) => b.v - a.v);
  $("#a-lista").innerHTML = '<p class="dica">Barra clara: reservado. Barra escura: pago. O valor ao lado é o reservado.</p>' + barras(L, RA((o) => o.emp));
  const cs = ["#2463A6", "#D69A32", "#16865D", "#A4282B", "#6D5BA8"];
  grafico("g-areas", { type: "line", data: { labels: E.r.anos, datasets: L.slice(0, 5).map((x, i) => ({ label: x.n, data: serie(E.r.anos.map((a) => (E.r.por_ano[a].func[x.f] || [0])[0])), borderColor: cs[i], backgroundColor: cs[i], tension: .2 })) }, options: { maintainAspectRatio: false, scales: { y: eixo(), x: { grid: { display: false } } }, plugins: { legend: { position: "bottom" }, tooltip: dica } } });
}
async function rPix() {
  const S = E.r.pix_situacao, t = (o, i) => (o.tipo.pix || [0, 0, 0])[i], emp = RA((o) => t(o, 0)), pago = RA((o) => t(o, 1)), n = soma(Object.values(S).map((x) => x[0]));
  kpis("#x-kpis", [["Reservado em emendas Pix", curto(emp), `emendas ${rotAno()}`], ["Pago", curto(pago), `${pct((100 * pago) / emp)} do reservado`], ["Planos de trabalho", nf(n), "de todos os anos"], ["Planos reprovados", nf(S.Reprovado?.[0]), `${curto(S.Reprovado?.[1])}, valor da época`, "kpi-alerta"]]);
  barrasAno("g-pix", [["Reservado", E.r.anos.map((a) => t(E.r.por_ano[a], 0)), "#D69A32"]], true);
  $("#x-sit").innerHTML = barras(Object.entries(S).map(([k, [q, v]]) => ({ n: `${k} (${nf(q)})`, v, c: k === "Reprovado" ? "#A4282B" : k === "Aprovado" ? "#16865D" : "#8FA3B8" })));
  $("#x-top").innerHTML = (await autores()).filter((a) => "dsx".includes(a.id[0])).map((a) => [a, V(a.pix)]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]).slice(0, 20).map(([a, v]) => `<li><span>${lkA(a.id, a.nome)}<span class="s">${esc(sig(a.partido, a.uf))} · ${CASA[a.casa]}</span></span><span class="v">${curto(v)}</span></li>`).join("");
}
function rMetodo() {
  const P = E.r.por_ano, c = E.r.conferencia, bb = soma(E.r.anos.map((a) => P[a].grupo.banco)), m = E.meta;
  $("#m-banco-n").textContent = `De ${E.r.anos[0]} para cá, ${curto(bb)} passaram pelos bancos; conseguimos ligar ${curto(c.banco_ligado_a_cidade)} a uma cidade.`;
  $("#m-semautor").innerHTML = `De 2018 a 2020, parte das emendas vem <b>sem autor</b>: ${["2018", "2019", "2020"].map((a) => `${pct((100 * P[a].sem_autor) / P[a].emp, 1)} do valor em ${a}`).join(", ")}. Elas entram nos totais, mas não em nenhum político.`;
  $("#m-semcod").innerHTML = `Pagamentos <b>sem o código da emenda</b> (${curto(c.pago_sem_codigo)} desde 2018) não podem ser ligados a ninguém e ficam de fora de "quem recebeu".`;
  $("#m-info").textContent = `Valores corrigidos até ${E.r.ipca_referencia}. Dívida com a União: ${m.divida_trimestre.replace(/^(\d+)_trimestre_0?(\d)$/, "$2º trimestre de $1")}. Contas refeitas em ${new Date(m.gerado_em).toLocaleDateString("pt-BR")}.`;
}

// ---------------------------------------------------------------- perfis (político, CNPJ e cidade)
const selAno = () => `<label class="dica">Ano da emenda <select class="mini" id="d-ano"><option value="">Todos os anos</option>${[...E.r.anos].reverse().map((a) => `<option ${+E.ano === a ? "selected" : ""}>${a}</option>`).join("")}</select></label>`;
const tab = (cab, L, n = 25) => (L.length ? `<div class="tabela-rolagem"><table class="ranking"><thead><tr>${cab.map((c, i) => `<th class="${i ? "num" : ""}">${c}</th>`).join("")}</tr></thead><tbody>${L.map((l, k) => `<tr${k >= n ? ' hidden data-resto' : ""}>${l.map((x, i) => `<td class="${i ? "num" : "quebra"}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${botaoMais(L.length, n)}` : '<p class="dica">Nada registrado neste ano.</p>');
const botaoMais = (t, n) => (t > n ? `<button class="btn-sec mais" type="button" data-abre>Mostrar mais (${nf(t - n)})</button>` : "");
const itens = (L, n = 15) => (L.length ? L.map((h, k) => `<div class="item"${k >= n ? " hidden data-resto" : ""}>${h}</div>`).join("") + botaoMais(L.length, n) : '<p class="dica">Nada registrado neste ano.</p>');
const corte = (vis, tot, oq) => (tot > vis ? `<p class="dica">Mostramos os ${nf(vis)} maiores de ${nf(tot)} ${oq}.</p>` : "");
const vv = (cod, v) => v * F(deCod(cod));
const porAno = (L) => L.filter((x) => noAno(x[0]));
const abas = (A) => { const v = A.filter((a) => a && a[2]); return `<div class="abas-f" role="tablist">${v.map(([id, r], i) => `<button role="tab" data-aba="${id}" aria-selected="${(E.aba && v.some((x) => x[0] === E.aba) ? E.aba === id : !i)}">${r}</button>`).join("")}</div>${v.map(([id, , h], i) => `<div data-painel="${id}" ${(E.aba && v.some((x) => x[0] === E.aba) ? E.aba === id : !i) ? "" : "hidden"}>${h}</div>`).join("")}`; };
const cabeca = (selo, nome, sub, foto) => `<div class="ficha-cab">${foto ? `<img src="${esc(foto)}" alt="" onerror="this.remove()">` : ""}<div><p class="selo">${selo}</p><h2>${esc(nome)}</h2><p class="sub">${sub}</p></div></div>`;
const etqSit = (s) => `<span class="etq${s === "Reprovado" ? " div" : s === "Aprovado" ? " inc" : ""}">plano: ${esc(s.toLowerCase())}</span>`;
const nomeA = (id) => { const a = E.autId.get(id); return a ? lkA(id, a.nome, a.partido ? ` <small>${esc(sig(a.partido, a.uf))}</small>` : "") : "Autor não informado"; };
const destino = (s) => ({ "MÚLTIPLO": "mais de um lugar", "Múltiplo": "mais de um lugar", "Sem informação": "destino não informado" }[s] || s);
const nEmenda = (c) => (/^\d{12}$/.test(c) ? `emenda ${c}` : `emenda de ${c.slice(0, 4)}, sem código`);

// ---------------------------------------------------------------- sócios (Receita Federal)
const soc = (u) => (E.cache["soc" + u] ??= fetch(`socios/${u}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => { delete E.cache["soc" + u]; return null; }));
const dataBR = (s) => (s ? s.split("-").reverse().join("/") : "—");
const mesBR = (m) => (m ? m.split("-").reverse().join("/") : "");
function pSocios(d, S, M, rz, autIds) {
  if (!S) return `<p class="dica">${M ? `O quadro de sócios deste CNPJ ainda não foi lido. A leitura é mensal (última: ${mesBR(M.mes)}).` : "O quadro de sócios não carregou. Tente de novo."}</p>`;
  const nome = (x) => (x[0] === "pj" ? `${lkSe(x[4], x[1])} <span class="etq">empresa ou entidade</span>${x[4] ? `<span class="sub seg">CNPJ ${x[4].replace(/(..)(...)(...)/, "$1.$2.$3")}</span>` : ""}` : x[5] ? `${lkD(x[5], x[1])} <span class="etq">é ou foi deputado(a) federal</span>` : esc(x[1] || "Sócio com até 20 anos (nome não mostrado)"));
  const pol = [...new Set(S.s.filter((x) => x[5]).map((x) => x[5]))];
  return `${pol.map((i) => `<p class="aviso-bancos">${lkD(i, S.s.find((x) => x[5] === i)[1])} é ou foi deputado(a) federal e aparece no quadro atual deste CNPJ, segundo a Receita Federal. ${autIds.has(i) ? "Também há emenda deste político paga a este CNPJ (veja em Quem mandou)." : "Não há emenda deste político paga a este CNPJ entre os maiores autores."} Isso, sozinho, não prova irregularidade: veja o cargo e a data de entrada.</p>`).join("")}
    ${S.s.length ? tabCargo("Nome", S.s.map((x) => [`<b>${nome(x)}</b>${x[6] ? `<span class="sub seg">representante: ${esc(x[6])}</span>` : ""}`, esc(x[2]), dataBR(x[3])]), 20) : `<p>A Receita não informa sócios para este CNPJ. É o normal em ${["cidade", "estado", "federal", "consorcio"].includes(d.g) ? "órgãos públicos" : "empresário individual e MEI, em que o dono é a própria empresa"}.</p>`}
    ${S.v ? `<h2 class="d-sec">Outros CNPJs que receberam emendas e têm sócio ou dirigente em comum (${nf(S.nv)})</h2>${corte(S.v.length, S.nv, "CNPJs")}${tab(["CNPJ"], S.v.map(([r, n, ks]) => [`${lkR(r, n)}<span class="sub seg">nos dois: ${esc(ks.slice(0, 3).map((k) => S.s[k][1]).join(", "))}${ks.length > 3 ? ` e mais ${ks.length - 3}` : ""}</span>`]), 15)}` : S.s.length ? '<p class="dica">Nenhum outro CNPJ que recebeu emenda tem sócio ou dirigente em comum com este.</p>' : ""}
    ${S.p ? `<h2 class="d-sec">Este CNPJ é sócio de outros que receberam emendas (${nf(S.np)})</h2>${corte(S.p.length, S.np, "CNPJs")}${tab(["CNPJ"], S.p.map(([r, n]) => [lkR(r, n)]))}` : ""}
    <p class="dica">Quadro atual na Receita Federal (${mesBR(M?.mes)}), que pode ser diferente do que havia quando a emenda foi paga. Consideramos a mesma pessoa só quando o nome e a parte do CPF que a Receita mostra são iguais. Ter sócio em comum não é irregular.</p>`;
}
const tabCargo = (t, L, n) => (cel() ? tab([t, "Desde"], L.map(([a, c, d]) => [`${a}<span class="sub seg">${c}</span>`, d]), n) : tab([t, "Cargo", "Desde"], L.map(([a, c, d]) => [a, `<span class="cargo">${c}</span>`, d]), n));   // no celular o cargo vai embaixo do nome
const lkD = (id, nome) => (E.autId.has(id) ? lkA(id, nome) : `<a href="${R0}quanto-custa-deputados/#dep-${id.slice(1)}">${esc(nome)} ↗</a>`);   // sem emenda desde 2018: perfil no site dos deputados
const lkSe = (rz, nome) => (E.nomes?.has(rz) ? lkR(rz, nome) : esc(nome));
async function nomes() { E.nomes ??= new Set((await pega("nomes.json")).map((x) => x[0])); return E.nomes; }

async function fPolitico(id) {
  const [d, , , SP] = await Promise.all([pega(`a/${id}.json`), autores(), cidades(), id[0] === "d" ? soc("politicos") : null]), noQuadro = SP?.[id] || []; const recIds = new Set(d.rec.map((x) => x[0]));
  const a = E.autId.get(id), emp = V(a.emp), pago = V(a.pago), em = porAno(d.em), pol = "ds".includes(id[0]);
  const cid = d.cid.map((c) => [c, V(c[3])]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]), rec = d.rec.map((r) => [r, V(r[4])]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]);
  const areas = {}; em.forEach((x) => { const o = (areas[x[2]] ??= [0, 0]); o[0] += vv(x[0], x[5]); o[1] += vv(x[0], x[7]); });
  const casa = pol ? L_casa(a) : "", tc = soma(cid.map((x) => x[1]));
  return [cabeca(CASA[a.casa], a.nome, `${esc(sig(a.partido, a.uf))}${pol ? "" : a.casa === "?" ? "Não encontramos este nome nas listas da Câmara e do Senado." : "Emenda coletiva: os dados não dizem qual político pediu."}`, a.foto) +
    `<div class="ficha-links">${selAno()}${casa}</div><div class="kpis" id="d-kpis"></div><div class="grade"><div class="span-7"><h2 class="d-sec">Em cada ano</h2><div class="canvas-box baixo"><canvas id="g-f"></canvas></div></div><div class="span-5"><h2 class="d-sec">Em que áreas</h2>${barras(Object.entries(areas).map(([n, [v, v2]]) => ({ n: area(n), v, v2 })).sort((x, y) => y.v - x.v).slice(0, 7), emp)}</div></div>` +
    abas([["cid", "Cidades", `<p class="dica">Dinheiro das emendas que chegou a prefeituras e órgãos municipais: ${curto(tc)}.${cobreBanco() ? " Até 2024 a lista é incompleta: o Banco do Brasil aparece como intermediário e o destino nem sempre é informado." : ""}</p>` + tab(["Cidade", "Recebeu", "Por habitante"], cid.map(([c, v]) => [lkC(c[0], `${c[1]}-${c[2]}`), `<b>${curto(v)}</b>`, brl(v / (E.cidId.get(c[0])?.pop || Infinity))]))],
      ["rec", "Quem recebeu", corte(d.rec.length, d.nrec, "CNPJs") + tab(["Quem recebeu", "Recebeu"], rec.map(([r, v]) => [`${lkR(r[0], r[1])}<span class="sub seg">${GRUPO[r[2]]}${r[3] ? " · " + esc(E.cidId.get(r[3])?.nome) : ""}</span>`, `<b>${curto(v)}</b>`]))],
      ["em", `Emendas (${nf(em.length)})`, itens(em.map((x) => `<div><span><b>${esc(area(x[2]))}</b> · ${esc(destino(x[4]))}</span><span class="v">${curto(vv(x[0], x[5]))}</span></div><p>${esc(x[3])}</p><small>${nEmenda(x[0])} · ${TIPO[x[1]]} · pago ${curto(vv(x[0], x[7]))}${x[8] > 1 ? ` · cancelado ${curto(vv(x[0], x[8]))}` : ""}</small>${x[9].length ? `<details><summary>Quem recebeu (${nf(x[10])})</summary><ul>${x[9].map(([rz, n, v]) => `<li>${lkR(rz, n)}: ${curto(vv(x[0], v))}</li>`).join("")}${x[10] > x[9].length ? `<li>e mais ${nf(x[10] - x[9].length)}</li>` : ""}</ul></details>` : ""}`))],
      d.npix && ["pix", "Emendas Pix: objeto", corte(d.pix.length, d.npix, "planos") + itens(porAno(d.pix).map((x) => `<div><span>${lkC(x[2], x[1])}</span><span class="v">${curto(vv(x[0], x[4]))}</span></div><p>${esc(x[3])}</p><small>${nEmenda(x[0])}</small> ${etqSit(x[5])}`))],
      noQuadro.length && ["qs", `Sócio ou dirigente (${nf(noQuadro.length)})`, `<p class="dica">CNPJs que receberam emendas, de qualquer político, e têm este nome no quadro atual da Receita Federal. Isso, sozinho, não prova irregularidade: veja o cargo e a data.</p>${tabCargo("CNPJ", noQuadro.map(([r, n, c, q]) => [`${lkR(r, n)}${recIds.has(r) ? '<span class="sub seg">também recebeu emenda deste político</span>' : ""}`, esc(c), dataBR(q)]))}`],
      d.nconv && ["conv", "Convênios", corte(d.conv.length, d.nconv, "convênios") + itens(porAno(d.conv).map((x) => `<div><span>${lkC(x[2], x[1])}</span><span class="v">${curto(vv(x[0], x[4]))}</span></div><p>${esc(x[3])}</p><small>${nEmenda(x[0])} · convênio ${esc(x[5])}</small>`))]]),
    () => { kpis("#d-kpis", [["Reservado", curto(emp), `${nf(em.length)} emendas`], ["Pago", curto(pago), `${pct((100 * pago) / emp)} do reservado`], ["Cidades que receberam", nf(cid.length), "prefeituras e órgãos municipais"], V(a.pix) && ["Em emendas Pix", curto(V(a.pix)), `${pct((100 * V(a.pix)) / emp)} do reservado`]]); barrasAno("g-f", [["Reservado", a.emp, "#8FB0D3"], ["Pago", a.pago, "#2463A6"]]); }];
}
const L_casa = (a) => `<a class="btn-sec" href="${R0}${a.casa === "dep" ? "quanto-custa-deputados/#dep-" : "quanto-custa-senadores/#sen-"}${a.id.slice(1)}">Quanto custa este político →</a>`;

async function fCnpj(rz) {
  const [S, , , SQ, SM] = await Promise.all([pega(`r/${rz.slice(-3)}.json`), autores(), cidades(), soc(rz.slice(-3)), soc("meta"), nomes()]), d = S[rz], sq = SQ?.[rz]; if (!d) throw new Error("CNPJ não encontrado");
  const v = V(d.anos), l = d.lig || {}, aut = d.aut.map((a) => [a, V(a[5])]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]), em = porAno(d.em), pix = porAno(d.pix), meses = Object.keys(d.mes), dev = l.divida;
  const casas = {}, parts = {}; aut.forEach(([a, x]) => { casas[a[2]] = (casas[a[2]] || 0) + x; if (a[3]) parts[a[3]] = (parts[a[3]] || 0) + x; });
  const outras = [["deputados", "Cota de deputados federais", "quanto-custa-deputados/"], ["senadores", "Cota de senadores", "quanto-custa-senadores/"], ["estaduais", "Deputados estaduais", "quanto-custa-deputados-estaduais/"], ["municipios", "Prefeituras do Ceará", "quanto-custa-municipios/"]].filter(([k]) => l[k]);
  const ligs = `${dev ? `<h2 class="d-sec">Dívida com a União: ${curto(dev)}</h2>${barras([["Em cobrança, sem acordo", l.cobranca, "#C84C4C"], ["Parcelada ou negociada", l.negociada, "#16865D"], ["Com garantia", l.garantida, "#2463A6"], ["Suspensa na Justiça", l.suspensa, "#D69A32"]].filter((x) => x[1]).map(([n, x, c]) => ({ n, v: x, c })), dev)}<p><a href="${R0}quanto-custa-devedores/#empresa-${rz}">Ver a dívida completa →</a></p>` : '<p>Não encontramos dívida deste CNPJ nas listas que cruzamos com a PGFN.</p>'}
    ${l.incentivo ? `<h2 class="d-sec">Incentivos fiscais: ${curto(l.incentivo)}</h2><p>É o que deixou de pagar de imposto desde 2015, segundo a Receita Federal. <a href="${R0}isencao-fiscal/">Ver incentivos fiscais →</a></p>` : ""}
    ${outras.length ? `<h2 class="d-sec">Também recebeu dinheiro público de</h2>${tab(["Origem", "Recebeu"], outras.map(([k, n, u]) => [`<a href="${R0}${u}">${n}</a>`, `<b>${curto(l[k])}</b>`]))}` : ""}<p class="dica">Valores da época, somando todos os anos de cada fonte. Dever à União, ter incentivo ou receber de mais de um lugar não é irregular por si só.</p>`;
  return [cabeca(GRUPO[d.g], d.nome, `CNPJ ${cnpjF(d.cnpjs[0][0])} · ${esc(d.nat)} · ${d.cid ? lkC(d.ib, d.cid) + "-" : ""}${esc(d.uf)}`) + `<div class="ficha-links">${selAno()}${dev ? `<span class="etq div">deve ${curto(dev)} à União</span>` : ""}${l.incentivo ? `<span class="etq inc">incentivos fiscais: ${curto(l.incentivo)}</span>` : ""}</div>
    <div class="kpis" id="d-kpis"></div><div class="grade"><div class="span-6"><h2 class="d-sec">Recebido, pelo ano da emenda</h2><div class="canvas-box baixo"><canvas id="g-f"></canvas></div></div><div class="span-6"><h2 class="d-sec">Mês em que o dinheiro entrou</h2><div class="canvas-box baixo"><canvas id="g-m"></canvas></div></div></div>` +
    abas([["aut", "Quem mandou", `${corte(d.aut.length, d.naut, "autores")}${tab(["Autor da emenda", "Mandou", "Parte"], aut.map(([a, x]) => [`${lkA(a[0], a[1])}<span class="sub seg">${esc(sig(a[3], a[4]))}${a[3] ? " · " : ""}${CASA[a[2]]}</span>`, `<b>${curto(x)}</b>`, pct((100 * x) / v)]))}${Object.keys(parts).length > 1 ? `<h2 class="d-sec">Por partido de quem mandou</h2>${barras(Object.entries(parts).map(([n, x]) => ({ n, v: x })).sort((x, y) => y.v - x.v).slice(0, 10), v)}` : ""}`],
      SM && ["soc", `Sócios e vinculações${sq?.s.length ? ` (${nf(sq.s.length)})` : ""}`, pSocios(d, sq, SM, rz, new Set(d.aut.map((x) => x[0])))],
      ["em", "Cada emenda", corte(d.em.length, d.nem, "emendas") + tab(["Emenda", "Recebeu"], em.map((x) => [`${nEmenda(x[0])}<span class="sub seg">${esc(area(x[2]))} · ${x[1] ? nomeA(x[1]) : "autor não informado"}</span>`, `<b>${curto(vv(x[0], x[3]))}</b>`]))],
      ["areas", "Áreas", `<p class="dica">Todos os anos, valores da época.</p>${barras(Object.entries(d.func).map(([n, x]) => ({ n: area(n), v: x })), soma(Object.values(d.func)))}`],
      d.npix && ["pix", "Emendas Pix: objeto", corte(d.pix.length, d.npix, "planos") + itens(pix.map((x) => `<div><span>${x[1] ? nomeA(x[1]) : "Autor não informado"}</span><span class="v">${curto(vv(x[0], x[3]))}</span></div><p>${esc(x[2])}</p><small>${nEmenda(x[0])}</small> ${etqSit(x[4])}`))],
      ["lig", "Dívida, incentivos e outras ligações", ligs],
      ["cn", "CNPJs", `<p class="dica">Matriz e filiais que receberam, todos os anos, valores da época.</p>${corte(d.cnpjs.length, d.ncnpj, "CNPJs")}${tab(["CNPJ", "Recebeu"], d.cnpjs.map(([c, n, x]) => [`${cnpjF(c)}<span class="sub seg">${esc(n)}</span>`, curto(x)]))}`]]) +
    '<p class="aviso-bancos">Receber emenda não é irregular. Os valores são os que a CGU registrou em nome deste CNPJ.</p>',
    () => { kpis("#d-kpis", [["Recebeu de emendas", curto(v), E.ano ? `emendas de ${E.ano}` : `${nf(d.n)} pagamentos`], ["Quem mandou", nf(E.ano ? aut.length : d.naut), "políticos, bancadas e comissões"], ["Deve à União", dev ? curto(dev) : "—", dev ? `${curto(l.cobranca)} em cobrança, sem acordo` : "nada nas listas cruzadas", dev ? "kpi-alerta" : ""], ["Incentivos fiscais", l.incentivo ? curto(l.incentivo) : "—", l.incentivo ? "desde 2015" : "nada na lista da Receita"]]);
      barrasAno("g-f", [["Recebido", d.anos, "#2463A6"]]);
      grafico("g-m", { type: "bar", data: { labels: meses.map((m) => `${m.slice(4)}/${m.slice(0, 4)}`), datasets: [{ label: "Recebido (valor da época)", data: Object.values(d.mes), backgroundColor: "#16865D" }] }, options: { maintainAspectRatio: false, scales: { y: eixo(), x: { grid: { display: false }, ticks: { maxTicksLimit: 6, maxRotation: 0 } } }, plugins: { legend: { display: false }, tooltip: dica } } }); }];
}
async function fCidade(ib) {
  await Promise.all([autores(), cidades()]); const c = E.cidId.get(ib); if (!c) throw new Error("Cidade não encontrada");
  const vazio = { aut: [], rec: [], func: {}, pix: [], conv: [], nrec: 0, npix: 0, nconv: 0 }, d = soma(c.pub) || soma(c.banco) || soma(c.out) || c.naut ? await pega(`c/${ib}.json`) : vazio;
  const v = vCid(c), aut = d.aut.map((a) => [a, V(a[5])]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]), rec = d.rec.map((r) => [r, V(r[4])]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]);
  const pub = rec.filter(([r]) => r[2] === "cidade"), out = rec.filter(([r]) => r[2] !== "cidade"), T = (L) => tab(["Quem recebeu", "Recebeu"], L.map(([r, x]) => [`${lkR(r[0], r[1])}<span class="sub seg">${GRUPO[r[2]]}</span>`, `<b>${curto(x)}</b>`]));
  return [cabeca("Cidade", `${c.nome} - ${c.uf}`, `${nf(c.pop)} habitantes`) + `<div class="ficha-links">${selAno()}<a class="btn-sec" href="${urlCidade(c)}" ${c.uf === "DF" ? "hidden" : ""}>Quanto custa esta prefeitura →</a></div>
    ${cobreBanco() ? `<div class="aviso-bancos">${avisoBanco("o total desta cidade")}</div>` : ""}<div class="kpis" id="d-kpis"></div><div class="grade"><div class="span-6"><h2 class="d-sec">Recebido, pelo ano da emenda</h2><div class="canvas-box baixo"><canvas id="g-f"></canvas></div></div><div class="span-6"><h2 class="d-sec">Em que áreas</h2>${barras(Object.entries(d.func).map(([n, L]) => ({ n: area(n), v: V(L) })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v).slice(0, 7), v)}</div></div>` +
    abas([["aut", "Quem mandou para a cidade", tab(["Autor da emenda", "Mandou", "Parte"], aut.map(([a, x]) => [`${lkA(a[0], a[1])}<span class="sub seg">${esc(sig(a[3], a[4]))}${a[3] ? " · " : ""}${CASA[a[2]]}</span>`, `<b>${curto(x)}</b>`, pct((100 * x) / v)]))],
      ["pub", "Prefeitura e órgãos", T(pub)], out.length && ["out", "Empresas e entidades daqui", `<p class="dica">Têm endereço na cidade, mas o serviço pode ter sido feito em outro lugar. Não entram no total da prefeitura.</p>${corte(d.rec.length, d.nrec, "CNPJs")}${T(out)}`],
      d.npix && ["pix", "Emendas Pix: objeto", corte(d.pix.length, d.npix, "planos") + itens(porAno(d.pix).map((x) => `<div><span>${x[1] ? nomeA(x[1]) : "Autor não informado"}</span><span class="v">${curto(vv(x[0], x[3]))}</span></div><p>${esc(x[2])}</p><small>${nEmenda(x[0])}</small> ${etqSit(x[4])}`))],
      d.nconv && ["conv", "Convênios", corte(d.conv.length, d.nconv, "convênios") + itens(porAno(d.conv).map((x) => `<div><span>${esc(x[5])}</span><span class="v">${curto(vv(x[0], x[3]))}</span></div><p>${esc(x[2])}</p><small>${nEmenda(x[0])} · convênio ${esc(x[4])} · ${x[1] ? nomeA(x[1]) : "autor não informado"}</small>`))]]),
    () => { kpis("#d-kpis", [["A prefeitura recebeu", curto(v), `emendas ${rotAno()}`], ["Por habitante", brl(v / c.pop), "no período escolhido"], ["Quem mandou", nf(aut.length), "políticos, bancadas e comissões"], V(c.banco) > 0 && ["Veio pelo Banco do Brasil", curto(V(c.banco)), "já somado no total: a emenda informa a cidade"]]); barrasAno("g-f", [["Recebido", c.pub.map((x, i) => x + c.banco[i]), "#2463A6"]]); }];
}
const PERFIL = { politico: fPolitico, cnpj: fCnpj, cidade: fCidade };
let pedido = 0;
async function abrir(tipo, id, manter) {
  const n = ++pedido, f = $("#ficha"), topo = manter ? f.scrollTop : 0; if (f.hidden) { E.antes = document.activeElement; E.ano = ""; }   // o perfil abre com todos os anos; o filtro da página volta ao fechar
  f.hidden = false; document.body.style.overflow = "hidden"; if (!manter) { E.aba = ""; $("#ficha-corpo").innerHTML = '<p class="sub">Carregando…</p>'; $("#ficha-fechar").focus(); }
  try { const [h, depois] = await PERFIL[tipo](id); if (n !== pedido) return; $("#ficha-corpo").innerHTML = h; depois(); f.scrollTop = topo; }
  catch (e) { console.error(e); if (n === pedido) $("#ficha-corpo").innerHTML = '<p class="sub">Não encontramos este perfil. Ele pode ter saído dos dados da CGU ou a conexão falhou; tente de novo.</p>'; }
}
function fechar() { pedido++; $("#ficha").hidden = true; render(); document.body.style.overflow = ""; E.antes?.focus?.(); if (/^#(politico|cnpj|cidade)-/.test(location.hash)) history.pushState(null, "", "#" + E.pag); E.prof = 0; }

// ---------------------------------------------------------------- busca da página inicial
let tq;
async function buscar() {
  const q = lisa($("#q").value.trim()), qd = q.replace(/\D/g, ""), el = $("#q-res"); if (q.length < 3) { el.hidden = true; return; }
  el.hidden = false; if (!el.children.length) el.innerHTML = "<p class='dica'>Procurando…</p>";
  const [A, C, N] = await Promise.all([autores(), cidades(), pega("nomes.json")]); if (q !== lisa($("#q").value.trim())) return;
  const ini = (n) => (lisa(n).startsWith(q) ? 0 : 1), b = (h, n, s) => `<button type="button" data-h="${h}"><span>${esc(n)}</span><small>${s}</small></button>`;
  const a = A.filter((x) => lisa(x.nome).includes(q)).sort((x, y) => ini(x.nome) - ini(y.nome)).slice(0, 6).map((x) => b(`politico-${x.id}`, x.nome, `${sig(x.partido, x.uf) || CASA[x.casa]}`));
  const c = C.filter((x) => lisa(x.nome).includes(q)).sort((x, y) => ini(x.nome) - ini(y.nome) || y.pop - x.pop).slice(0, 6).map((x) => b(`cidade-${x.ibge}`, x.nome, `cidade · ${x.uf}`));
  const r = N.filter((x) => (qd.length >= 5 ? x[0].startsWith(qd.slice(0, 8)) : lisa(x[1]).includes(q))).slice(0, 12).map((x) => b(`cnpj-${x[0]}`, x[1], `${GRUPO[x[3]].split(" ")[0]} · ${esc(x[2])}`));
  el.innerHTML = a.concat(c, r).join("") || "<p>Nada encontrado. Tente só uma parte do nome.</p>";
}

// ---------------------------------------------------------------- navegação
const PAGS = { inicio: rInicio, politicos: rPoliticos, recebeu: rRecebeu, cidades: rCidades, estados: rEstados, areas: rAreas, pix: rPix, metodo: rMetodo };
async function render() { if ($("#ficha").hidden) E.ano = E.filtro; $("#f-nota").textContent = ipca() ? `valores de hoje (${E.r.ipca_referencia})` : "valores da época"; $("#filtros").hidden = E.pag === "metodo"; try { await PAGS[E.pag](); } catch (e) { console.error(e); $("#aviso").hidden = false; $("#aviso").textContent = "Não foi possível carregar os dados. Atualize a página para tentar de novo."; } }
function irPara(p) {
  E.pag = p; $$(".pagina").forEach((s) => s.classList.toggle("ativa", s.dataset.pag === p));
  $$(".menu nav button").forEach((b) => (b.dataset.pag === p ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  $("#menu").classList.remove("aberto"); $("#veu").hidden = true; render(); scrollTo(0, 0);
}
function rota() {
  const h = location.hash.slice(1), m = h.match(/^(politico|cnpj|cidade)-([a-z0-9]+)$/);
  if (m) { if (!$(".pagina.ativa")) irPara("inicio"); E.prof = (E.prof || 0) + 1; abrir(m[1], m[2]); return; }
  if (!$("#ficha").hidden) { pedido++; $("#ficha").hidden = true; document.body.style.overflow = ""; E.prof = 0; if (PAGS[h] && h === E.pag) { render(); return; } }
  irPara(PAGS[h] ? h : "inicio");
}
const perfilAberto = () => !$("#ficha").hidden && location.hash.match(/^#(politico|cnpj|cidade)-([a-z0-9]+)$/);
function mudaAno(a) { const m = perfilAberto(); E.ano = a; if (m) { abrir(m[1], m[2], true); return; } E.filtro = a; $("#f-ano").value = a; render(); }
async function iniciar() {
  try { [E.r, E.meta] = await Promise.all([pega("resumo.json"), pega("meta.json")]); }
  catch { $("#aviso").hidden = false; $("#aviso").textContent = "Os dados não carregaram. Atualize a página em alguns minutos."; return; }
  $("#f-ano").innerHTML = '<option value="">Todos os anos</option>' + [...E.r.anos].reverse().map((a) => `<option>${a}</option>`).join("");
  E.filtro = E.ano = String(E.r.anos.at(-1)); $("#f-ano").value = E.ano;
  $("#atualizado").textContent = `Atualizado em ${new Date(E.meta.gerado_em).toLocaleDateString("pt-BR")}`; rota();
}
const ordenar = (th) => { const { tab: k, ord: c } = th.dataset, [a, d] = E.ord[k]; E.ord[k] = [c, a === c ? -d : c === "nome" ? 1 : -1]; render(); };
document.addEventListener("click", (e) => {
  const t = e.target, ir = t.closest("[data-ir], .menu nav button"); if (ir) { const p = ir.dataset.ir || ir.dataset.pag; if (!$("#ficha").hidden) fechar(); if (location.hash === "#" + p) irPara(p); else location.hash = p; return; }
  const h = t.closest("[data-h]"); if (h) { location.hash = h.dataset.h; return; }
  const mm = t.closest("[data-mapa]"); if (mm) { MP.modo = mm.dataset.mapa; MP.uf = ""; rMapa().catch(erroMapa); return; }
  const md = t.closest("[data-med]"); if (md) { MP.med = md.dataset.med; rMapa().catch(erroMapa); return; }
  const es = t.closest("[data-est]"); if (es) { MP.modo = "cid"; MP.uf = es.dataset.est; rMapa().catch(erroMapa); return; }
  const ci = t.closest("[data-cid]"); if (ci) { location.hash = `cidade-${ci.dataset.cid}`; return; }
  const u = t.closest("[data-uf]"); if (u) { $("#c-uf").value = ""; opcoes($("#c-uf"), UFS, (x) => UF_NOME[x]); $("#c-uf").value = u.dataset.uf; location.hash = "cidades"; return; }
  const th = t.closest("th[data-ord]"); if (th) { ordenar(th); return; }
  const ab = t.closest("[data-aba]"); if (ab) { E.aba = ab.dataset.aba; $$("[data-aba]").forEach((b) => b.setAttribute("aria-selected", b === ab)); $$("[data-painel]").forEach((p) => (p.hidden = p.dataset.painel !== E.aba)); return; }
  const mo = t.closest("[data-abre]"); if (mo) { const R = $$("[data-resto][hidden]", mo.parentElement); R.slice(0, 50).forEach((x) => (x.hidden = false)); if (R.length <= 50) mo.remove(); else mo.textContent = `Mostrar mais (${nf(R.length - 50)})`; return; }
  const m = t.closest(".mais[id$='-mais']"); if (m) { E.lim[m.id[0]] += 100; render(); }
});
document.addEventListener("change", (e) => { if (e.target.id === "d-ano") mudaAno(e.target.value); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#ficha").hidden) fechar(); const th = e.target.closest?.("th[data-ord]"); if (th && e.key === "Enter") ordenar(th); const es = e.target.closest?.("path[data-est]"); if (es && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); MP.modo = "cid"; MP.uf = es.dataset.est; rMapa().catch(erroMapa); } });
$("#f-ano").onchange = (e) => mudaAno(e.target.value); $("#f-ipca").onchange = () => mudaAno(E.ano);
const adia = (k) => () => { E.lim[k] = 50; clearTimeout(tq); tq = setTimeout(render, 200); };
[["p", ["p-q", "p-casa", "p-uf", "p-part"]], ["r", ["r-q", "r-g", "r-uf", "r-div"]], ["c", ["c-q", "c-uf", "c-pop"]]].forEach(([k, ids]) => ids.forEach((i) => $("#" + i).addEventListener("input", adia(k))));
$("#q").oninput = () => { clearTimeout(tq); tq = setTimeout(buscar, 200); };
$("#busca").onsubmit = (e) => { e.preventDefault(); buscar(); };
$("#ficha-fechar").onclick = fechar; $("#ficha-voltar").onclick = () => (E.prof > 1 ? history.back() : fechar());
$("#ficha").onclick = (e) => { if (e.target.id === "ficha") fechar(); };
$("#abrir-menu").onclick = () => { $("#menu").classList.add("aberto"); $("#veu").hidden = false; };
$("#veu").onclick = () => { $("#menu").classList.remove("aberto"); $("#veu").hidden = true; };
addEventListener("hashchange", rota); addEventListener("popstate", () => { if (!/^#(politico|cnpj|cidade)-/.test(location.hash) && !$("#ficha").hidden) rota(); });
iniciar();
})();
