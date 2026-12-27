// Data real de alteração no sitemap. Compara o conteúdo de cada página com data/lastmod.json e só troca a data de quem mudou.
// node scripts/lastmod.mjs roda depois do build e atualiza o mapa. Com --check (publicação) só confere e escreve o sitemap.
import fs from "node:fs";
import { createHash } from "node:crypto";
const MAPA = "data/lastmod.json", SITEMAP = "dist/sitemap.xml", so = process.argv.includes("--check");
const D = JSON.parse(fs.readFileSync("site.config.json", "utf8")).dominio.replace(/\/$/, "");
// Conta só título, descrição, dados estruturados e conteúdo. Ficam fora formulário, comparação com vizinhos, menu, rodapé, avisos e versões de arquivo.
const digital = h => createHash("sha256").update([
  h.match(/<title>[\s\S]*?<\/title>/)?.[0], h.match(/<meta name="description"[^>]*>/)?.[0], h.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/)?.[0],
  h.match(/<main[\s\S]*?<\/main>/)?.[0].replace(/<section class="sec" id="formulario">[\s\S]*?<\/section>/, "").replace(/<section class="sec" id="parecidos">[\s\S]*?<\/section>/, "").replace(/<section[^>]*><div class="wrap"><h2>Compare com os mais próximos<\/h2>[\s\S]*?<\/section>/, "").replace(/<div class="barra">[\s\S]*?<\/div>/, ""),
].join("\n").replace(/\?v=[\w-]+/g, "")).digest("hex").slice(0, 16);

const xml = fs.readFileSync(SITEMAP, "utf8"), urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].slice(D.length));
const velho = fs.existsSync(MAPA) ? JSON.parse(fs.readFileSync(MAPA, "utf8")) : {}, novo = {}, mudou = [];
const hoje = process.env.LASTMOD_DATA || new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
for (const u of urls) {
  const hash = digital(fs.readFileSync(`dist${u}index.html`, "utf8"));
  if (velho[u]?.hash === hash) novo[u] = velho[u]; else { novo[u] = { data: hoje, hash }; mudou.push(u); }
}
const saiu = Object.keys(velho).filter(u => !novo[u]);
if (so && (mudou.length || saiu.length)) { console.error(`lastmod: ${MAPA} desatualizado (${[...mudou, ...saiu].join(", ")}). Rode npm run build e envie o arquivo.`); process.exit(1); }
if (!so) fs.writeFileSync(MAPA, "{\n" + Object.entries(novo).map(([u, v]) => `  ${JSON.stringify(u)}: ${JSON.stringify(v)}`).join(",\n") + "\n}\n");
fs.writeFileSync(SITEMAP, xml.replace(/<loc>([^<]+)<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?/g, (_, l) => `<loc>${l}</loc><lastmod>${novo[l.slice(D.length)].data}</lastmod>`));
console.log(`lastmod: ${urls.length} páginas, ${mudou.length} com data nova`);
