// Portão RESF: falha o build se um contrato quebrar.
import fs from "node:fs"; import path from "node:path";
const E = JSON.parse(fs.readFileSync("data/empreendimentos.json")), C = JSON.parse(fs.readFileSync("site.config.json")), err = [];
const anda = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? anda(path.join(d, f.name)) : [path.join(d, f.name)]);
const P = anda("dist").filter(f => f.endsWith(".html")), tit = new Map(), des = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const PROIBIDOS = [/(?<!more)vibraresidencial\.com\.br/, /blob\.core\.windows/, /GTM-MHBH3GP|G-Q55V8X1X3Y|AW-724629889|AW-482026365|616291712486268|2614420589848/, /\btegra|moretegra/i, /GTM-PGCR4R47/, /\b(undefined|NaN|null null)\b/, /href="[^"]*(google\.com\/maps\/search)/];
for (const f of P) {
  const h = fs.readFileSync(f, "utf8"), e = m => err.push(`${f}: ${m}`);
  if ((h.match(/<h1[ >]/g) || []).length !== 1) e("deve ter um H1");
  const t = h.match(/<title>(.*?)<\/title>/)[1]; if (tit.has(t)) e("título repetido em " + tit.get(t)); tit.set(t, f);
  for (const r of PROIBIDOS) { const m = h.match(r); if (m) e("conteúdo proibido: " + m[0]); }
  if (!C.indexar && !h.includes('content="noindex,nofollow"')) e("sem noindex em homologação");
  for (const [, u] of h.matchAll(/(?:href|src|srcset)="(\/[^"#?]*)/g)) if (!fs.existsSync("dist" + u + (u.endsWith("/") ? "index.html" : ""))) e("link quebrado " + u);
  for (const [, a] of h.matchAll(/href="#([^"]+)"/g)) if (!h.includes(`id="${a}"`)) e("âncora sem destino #" + a);
  for (const [i] of h.matchAll(/<img [^>]*>/g)) if ((!/ alt="[^"]+"/.test(i) && !i.includes("/img/whatsapp.webp")) || !/ width="\d+"/.test(i)) e("img sem alt ou dimensão");
  const g = JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])["@graph"], fq = g.find(n => n["@type"] === "FAQPage");
  const vis = [...h.matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p>/g)].map(m => des(m[1]) + "|" + des(m[2]));
  if (JSON.stringify(vis) !== JSON.stringify((fq?.mainEntity || []).map(q => q.name + "|" + q.acceptedAnswer.text))) e("FAQ visível difere do JSON-LD");
}
for (const x of E) {
  const h = fs.readFileSync(`dist/empreendimentos/${x.slug}/index.html`, "utf8"), e = m => err.push(`${x.slug}: ${m}`);
  if ((h.match(/class="fact"/g) || []).length !== 4) e("faixa de fatos deve ter 4 posições");
  const proprio = h.split("Compare com os mais próximos")[0];
  if (!x.vendido && !x.preco && /Preço a partir de/.test(proprio)) e("preço em breve lançamento");
  if (x.preco && !proprio.includes("R$ " + x.preco.toLocaleString("pt-BR"))) e("preço ausente");
  if (!x.vendido && !x.preco && /à venda/.test(proprio)) e("breve lançamento descrito como à venda");
  if (x.vendido && /id="valores"/.test(h)) e("bloco de valores em esgotado");
  if (!/<picture>/.test(h)) e("sem capa");
}
if (C.formulario_ativo) for (const [k, v] of Object.entries({ "greenn.form_id": C.greenn.form_id, "privacidade.controlador": C.privacidade.controlador, "corretor.whatsapp": C.corretor.whatsapp })) if (!v) err.push(`formulario_ativo=true exige ${k}`);
if (C.indexar) for (const [k, v] of Object.entries({ formulario_ativo: C.formulario_ativo, "corretor.nome": C.corretor.nome, "corretor.creci": C.corretor.creci })) if (!v) err.push(`indexar=true exige ${k}`);
for (const f of P) { const h = fs.readFileSync(f, "utf8"); if (h.includes('id="mv-lead-form"')) for (const o of C.rendas) if (!h.includes(`<option>${o}</option>`)) err.push(`${f}: falta a faixa ${o}`); }
/* Padrão dos sites: badge do WhatsApp com origem, modal, consentimento e identidade em toda página; política com controlador. */
for (const f of P) { const h = fs.readFileSync(f, "utf8"), ob = f.includes("obrigado"); for (const t of ['id="mv-wag-tpl"', "data-mv-consent", "data-mv-manage", "data-mv-page-identity=", ...(ob ? ["data-mv-thanks"] : [`https://wa.me/${C.corretor.whatsapp}?text=`, "data-page="])]) if (!h.includes(t)) err.push(`${f}: falta ${t}`); if (h.includes("%%JS%%")) err.push(`${f}: script não resolvido`); }
/* Meta: textos e configuração andam juntos. Desligada, nada carrega e o site diz que não usa. O ID do Pixel nunca entra no Git: fica no GTM e no segredo do gateway. */
{ const g = C.medicao.gateway, on = g.ativo === true, pol = fs.readFileSync("dist/politicadeprivacidade/index.html", "utf8"), hm = fs.readFileSync("dist/index.html", "utf8");
  if (on && !/^pk_mv_[A-Za-z0-9]{16,}$/.test(g.key)) err.push("gateway.key inválida");
  if (Object.values({ ...C.medicao, ...g }).some(v => /^\d{14,20}$/.test(String(v)))) err.push("ID de Pixel no config: ele fica só no GTM e no wrangler");
  if (/<!--/.test(pol)) err.push("marcador condicional sobrou na política");
  if (on === pol.includes("não usa o Pixel da Meta") || on !== hm.includes("Google e a Meta")) err.push("texto de privacidade não corresponde ao uso da Meta"); }
if (!fs.readFileSync("dist/politicadeprivacidade/index.html", "utf8").includes(C.privacidade.controlador)) err.push("política sem o controlador do config");
for (const r of PROIBIDOS.slice(0, 5)) { const m = fs.readFileSync("dist/site.js", "utf8").match(r); if (m) err.push("site.js: conteúdo proibido " + m[0]); }
if (C.habitacao.vigencia !== String(new Date().getFullYear())) console.warn(`AVISO: limites HIS/HMP são de ${C.habitacao.vigencia}; revisar o decreto do ano.`);
if (err.length) { console.error(err.slice(0, 40).join("\n") + `\n${err.length} erro(s)`); process.exit(1); }
console.log(`validate: ${P.length} páginas, ${tit.size} títulos únicos, 0 erros`);
