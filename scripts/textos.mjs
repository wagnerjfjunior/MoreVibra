// Arquivos de texto para assistentes de IA e pessoas. Roda depois do build.mjs e só escreve em dist/. Mesmos dados e mesmas regras das páginas.
import fs from "node:fs";
const J = f => JSON.parse(fs.readFileSync(f, "utf8"));
const C = J("site.config.json"), E = J("data/empreendimentos.json"), D = C.dominio.replace(/\/$/, ""), A = C.corretor;
const rs = n => "R$ " + n.toLocaleString("pt-BR"), br = d => d.split("-").reverse().join("/");
const venda = E.filter(e => !e.vendido).sort((a, b) => a.nome.localeCompare(b.nome, "pt")), esgot = E.filter(e => e.vendido).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
const coleta = E.map(e => e.coletado).sort().at(0), url = e => `${D}/empreendimentos/${e.slug}/`;
const lugar = e => e.bairro ? `${e.bairro}, ${e.zona}` : `${e.zona} de São Paulo`;
const varanda = { com: "com varanda", opcao: "com opção de varanda" }, vaga = { com: "com vaga", opcao: "com opção de vaga", sem: "sem vaga" };
const estacao = e => e.estacao && `${e.estacao.min} min ${e.estacao.modo}: ${/^(Futura|Terminal)/.test(e.estacao.nome) ? "" : "estação "}${e.estacao.nome}`;
const precos = Object.values(J("data/precos.json").itens), dataPreco = precos.every(p => p.confirmado) ? precos.map(p => p.confirmado.data).sort().at(0) : coleta;
const aviso = `Preço de referência de ${br(dataPreco)} e renda de referência de ${br(coleta)}. Podem mudar sem aviso: confirme valores e disponibilidade com o corretor.`;
const ficha = e => [`### ${e.nome}`, ...[
  ["Página", url(e)], ["Situação", e.estagio], ["Local", lugar(e)], ["Endereço", e.rua && `${e.rua}, São Paulo, SP`],
  ["Plantas", [e.quartos.length && `${e.quartos.join(" e ")} ${e.quartos.length === 1 && e.quartos[0] === 1 ? "quarto" : "quartos"}`, e.areas.length && (e.areas.length === 1 ? `${e.areas[0]} m²` : `${e.areas[0]} a ${e.areas.at(-1)} m²`), varanda[e.varanda], vaga[e.vaga]].filter(Boolean).join("; ")],
  ["Transporte", estacao(e)], ["Preço a partir de", e.preco && rs(e.preco)], ["Renda familiar a partir de", e.renda && rs(e.renda)],
].filter(l => l[1]).map(l => `- ${l[0]}: ${l[1]}`)].join("\n");

const T = {
  "llms-full.txt": `# MoreVibra: ficha completa

> Portal independente de corretagem com empreendimentos da Vibra Residencial em São Paulo. Não é o site oficial da incorporadora.

Corretor: ${A.nome}, CRECI-SP ${A.creci}.
${aviso}

## Guias
- Todos os empreendimentos: ${D}/empreendimentos/
- Apartamento na planta: ${D}/apartamento-na-planta/
- Minha Casa, Minha Vida: ${D}/minha-casa-minha-vida/

## À venda e em breve lançamento (${venda.length})

${venda.map(ficha).join("\n\n")}

## 100% vendidos (${esgot.length})

${esgot.map(e => `- ${e.nome}: ${lugar(e)}. ${url(e)}`).join("\n")}
`,
  "ai.txt": `# ai.txt do MoreVibra: ${D}/
# Buscar, ler, resumir e citar os textos deste site é permitido, com link para a página de origem.
# As imagens são de terceiros, usadas com autorização, e não estão liberadas para treinar modelos.
# Portal independente de corretagem. Não é o site oficial da incorporadora.
# ${aviso}
# Resumo: ${D}/llms.txt
# Ficha completa: ${D}/llms-full.txt

User-Agent: *
Allow: /
Disallow: /img/
`,
  "humans.txt": `/* EQUIPE */
Corretor: ${A.nome}, CRECI-SP ${A.creci}
Local: São Paulo, SP, Brasil
Contato: ${D}/#formulario

/* SITE */
${C.nome}: portal independente de corretagem com empreendimentos da Vibra Residencial
Idioma: português do Brasil
Privacidade: ${D}/politicadeprivacidade/
`,
};
const err = [];
for (const [f, t] of Object.entries(T)) {
  if (/\b(undefined|NaN|null)\b|\[object/.test(t)) err.push(`${f}: valor vazio`);
  if (/(?<!more)vibraresidencial\.com\.br|blob\.core\.windows/.test(t)) err.push(`${f}: domínio de terceiro`);
  for (const [, u] of t.matchAll(new RegExp(D.replace(/\./g, "\\.") + "(/[^\\s#]*)", "g"))) if (!fs.existsSync("dist" + u + (u.endsWith("/") ? "index.html" : "")) && !T[u.slice(1)]) err.push(`${f}: link quebrado ${u}`);
  fs.writeFileSync(`dist/${f}`, t);
}
if (!fs.readFileSync("dist/index.html", "utf8").includes('id="formulario"')) err.push("humans.txt: a home não tem #formulario");
if (err.length) { console.error(err.join("\n")); process.exit(1); }
console.log(`textos: ${Object.keys(T).join(", ")}`);
