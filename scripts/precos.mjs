// Mapa de preços a confirmar. Fonte: data/precos.json. Regra: vale o preço confirmado; sem confirmação, vale o maior entre a vitrine e o texto legal.
// node scripts/precos.mjs aplica o mapa em data/empreendimentos.json e refaz docs/PRECOS_A_CONFIRMAR.md. Com --check só confere (roda na publicação).
import fs from "node:fs";
const MAPA = "data/precos.json", BASE = "data/empreendimentos.json", DOC = "docs/PRECOS_A_CONFIRMAR.md", so = process.argv.includes("--check");
const P = JSON.parse(fs.readFileSync(MAPA, "utf8")), bruto = fs.readFileSync(BASE, "utf8"), E = JSON.parse(bruto), err = [];
const rs = n => n == null ? "Sem divergência" : "R$ " + n.toLocaleString("pt-BR"), br = d => d.split("-").reverse().join("/");
const vale = p => p.confirmado?.preco ?? Math.max(p.vitrine, p.texto_legal ?? 0);
let novo = bruto, mudou = 0;
for (const [slug, p] of Object.entries(P.itens)) {
  const e = E.find(e => e.slug === slug);
  if (!e || e.vendido || !e.preco) { err.push(`${slug}: não está à venda com preço; revisar o mapa`); continue; }
  if (p.confirmado && !(p.confirmado.preco > 0 && /^\d{4}-\d\d-\d\d$/.test(p.confirmado.data) && p.confirmado.fonte)) err.push(`${slug}: confirmado exige preco, data (AAAA-MM-DD) e fonte`);
  if (e.preco === vale(p)) continue;
  if (so) { err.push(`${slug}: base com ${rs(e.preco)}, mapa manda ${rs(vale(p))}; rode node scripts/precos.mjs`); continue; }
  const i = novo.indexOf(`"slug": "${slug}"`), j = novo.indexOf('"preco": ', i);
  novo = novo.slice(0, j) + novo.slice(j).replace(/"preco": [\d.]+/, `"preco": ${vale(p)}`); mudou++;
}
const L = Object.entries(P.itens).map(([slug, p]) => ({ p, nome: E.find(e => e.slug === slug)?.nome ?? slug })).sort((a, b) => Math.abs(vale(b.p) - b.p.vitrine) - Math.abs(vale(a.p) - a.p.vitrine));
const pend = L.filter(l => !l.p.confirmado).length;
const doc = `# Preços a confirmar com a Vibra

Gerado por \`scripts/precos.mjs\` a partir de \`data/precos.json\`. Não editar à mão.

Coleta: ${br(P.coletado)}. Pendentes: ${pend} de ${L.length}. Até a confirmação, o site publica o maior valor.
O texto legal é o menor preço das unidades HIS, não do prédio todo.

| Empreendimento | Vitrine | Texto legal | Publicado | Mudou em relação à vitrine? | Situação |
|---|---|---|---|---|---|
${L.map(({ p, nome }) => `| ${nome} | ${rs(p.vitrine)} | ${rs(p.texto_legal)} | **${rs(vale(p))}** | ${vale(p) === p.vitrine ? "Não" : `Sim, ${vale(p) > p.vitrine ? "+" : "−"}${rs(Math.abs(vale(p) - p.vitrine))}`} | ${p.confirmado ? `Confirmado em ${br(p.confirmado.data)}: ${p.confirmado.fonte}` : "A confirmar"} |`).join("\n")}

## Quando o preço correto chegar
1. Em \`data/precos.json\`, trocar \`"confirmado": null\` por \`{ "preco": 000000, "data": "AAAA-MM-DD", "fonte": "tabela da Vibra" }\`.
2. Rodar \`node scripts/precos.mjs\` e publicar. O preço confirmado passa a valer, seja maior ou menor.
`;
if (so) { if (!fs.existsSync(DOC) || fs.readFileSync(DOC, "utf8") !== doc) err.push(`${DOC} desatualizado; rode node scripts/precos.mjs`); }
else if (!err.length) { JSON.parse(novo); fs.writeFileSync(BASE, novo); fs.writeFileSync(DOC, doc); }
if (err.length) { console.error(err.join("\n")); process.exit(1); }
console.log(so ? `precos: ${L.length} no mapa, ${pend} a confirmar, base em dia` : `precos: ${mudou} alterados, ${pend} a confirmar`);
