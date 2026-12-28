# MoreVibra

Portal independente de corretagem com os empreendimentos Vibra em São Paulo, no padrão RESF do MoreNumTegra. Site estático, sem dependências.

    npm run build && npm run validate && npm run serve   # http://localhost:8090

| Onde | O quê |
|---|---|
| `site.config.json` | Domínio, corretor, CRECI, WhatsApp, Greenn, GTM e limites HIS/HMP. `null` = recurso desligado |
| `data/empreendimentos.json` | Fatos por empreendimento, com fonte, data e alertas |
| `data/palavras-chave.json` | Mapa RESF: a busca principal de cada página, com volume. Uma busca, uma página dona |
| `data/carrossel.json` | Destaques do topo da home: ordem, texto, foto e link. Imóvel vendido ou foto inexistente derruba o build |
| `data/regioes.json` | Texto próprio de cada zona. Dados entram por `{slug.campo}`; número digitado à mão é recusado |
| `src/runtime/` | Módulos portados do JDP (`fbedc96`): consentimento V3, medição, origem do lead, formulário 49, gate do WhatsApp |
| `tests/fluxo.py` | Fluxo no navegador com a Greenn simulada (nenhum lead real) |
| `scripts/build.mjs` | Molde único de todas as páginas |
| `scripts/validate.mjs` | Portão: links, FAQ = JSON-LD, 4 fatos, preços, IDs e marcas de terceiros |
| `scripts/extract_vibra.py` → `normalize_vibra.py` → `media.py` | Atualização a partir da origem |
| `docs/` | Medição e divergências. Roteiro geral: `docs/frameworks/resf/PROTOCOLO_RESF.md` no MoreNumTegra |

## Publicar
Duas chaves em `site.config.json`, cada uma com seu portão no `validate`:

| Chave | Efeito | Exige |
|---|---|---|
| `formulario_ativo` | O formulário envia para a Greenn no domínio oficial | `greenn.form_id`, `privacidade.controlador`, `corretor.whatsapp` |
| `indexar` | Tira o `noindex`, abre o robots e gera o sitemap | `formulario_ativo`, `corretor.nome`, `corretor.creci` |

Antes de indexar, resolver `docs/DIVERGENCIAS_ORIGEM_2026-12-23.md`. Depois, enviar o sitemap no Search Console.
GTM: contêiner no padrão JDP V7 + dados protegidos da V10; o arquivo importável fica fora deste repositório público. Detalhes em `docs/MEDICAO_GTM.md`.
Faixas de renda do formulário (`rendas`) e do Minha Casa, Minha Vida (`mcmv`) também ficam no config.

Todo janeiro: revisar os limites HIS/HMP no decreto do ano. O build avisa.

## Imagens do carrossel
Em `public/img/carrossel` (640 e 1200 px).

| Arquivo | Origem |
|---|---|
| `casa-propria` | pexels.com/photo/8292791 (uso comercial livre) |
| `investidor` | pixabay.com/photos/2724245 (Pixabay Content License) |
| `minha-casa-minha-vida` | Arquivo oficial do Ministério das Cidades (gov.br/cidades, Central de conteúdos, Marcas e Manual). Não alterar cor nem proporção; manter área livre em volta |
| `fgts` | Enviado pelo Wagner. Não há autorização de uso arquivada |

Os destaques com logotipo público levam o `aviso` de que o site não tem vínculo com o governo nem com a Caixa. Não usar fotos de resultado de busca. No destaque de investidor, não prometer valorização nem renda.

## Simulador
`/simulador/` e a página de cada imóvel à venda usam a mesma conta (`src/runtime/simulador.js`). Faixas, juros e hipóteses ficam em `mcmv`, no `site.config.json`; a fonte dos juros está no campo `fonte_juros`. Preço e renda de referência vêm dos dados. O resultado aparece sem cadastro, e renda e saldo digitados não saem da página: só a faixa de renda é preenchida no formulário. Teste: `python3 tests/topo_simulador.py`.

## Changelog
- 2026-12-28: carrossel com logotipos do Minha Casa, Minha Vida e do FGTS e fotos licenciadas para casa própria e investidor.
- 2026-12-28: carrossel no topo da home; simulador próprio com página e versão em cada imóvel; aviso de cookies curto (o detalhe continua em Personalizar e na política); motivo do WhatsApp já escolhido; home mostra 9 imóveis e abre os demais por botão. Evento novo `mv_simulation` no dataLayer, só com a quantidade de resultados: falta criar o acionador no GTM.
- 2026-12-27: quatro tempos de deslocamento da origem retirados por não baterem com as coordenadas ou entre si (Jardim Bonfiglioli, Vista Butantã, Veleiros e Rio Bonito), até confirmação da Vibra. Lista em `docs/DIVERGENCIAS_ORIGEM_2026-12-23.md`; `normalize_vibra.py` mantém a retirada.
- 2026-12-27: mapa de palavras-chave por página e trava no `validate`: busca sem dona ou com duas donas, título ou H1 sem a busca principal. Zonas Leste, Oeste e Sul ganham guia próprio e tabela de preços. URLs, títulos, descrições e H1 não mudaram. Vendeu ou lançou um empreendimento? Atualize o texto da zona em `data/regioes.json`.
- 2026-12-27: origem do lead ao usar o botão Voltar: `src/runtime/attribution.js` relê a escolha antes do `consent.js`, igual ao JDP. Novo teste `node tests/attribution.mjs --mutations` (44 casos, 28 mutações); sem a correção, 3 casos falham. Consentimento e envio não mudaram.
- 2026-12-26: testes sem nenhuma rede (proxy inválido). Antes, o envio com `keepalive` do `fluxo.py` escapava do bloqueio e 9 eventos de teste (PageView e ViewContent, sem lead nem dado pessoal) chegaram à Meta.
- 2026-12-27: sitemap com `<lastmod>` real por página. `scripts/lastmod.mjs` compara o conteúdo com `data/lastmod.json`; `npm run build` atualiza o mapa, que precisa ir junto no commit, e a publicação confere.
- 2026-12-26: `consent.js`: ao voltar pelo navegador depois de recusar em outra página, a página recarrega sem as tags antes de o Pixel contar. Política explica a associação com a conta Google (Google Signals).
- 2026-12-26: Meta **ligada** (`medicao.gateway.ativo: true`): Pixel pelo GTM (versão 4) e gateway, com aviso de cookies e política novos. Reverter: `false` e publicar.
- 2026-12-25: Pixel da Meta e gateway próprio prontos e **desligados** (`medicao.gateway.ativo`). O mesmo interruptor troca aviso de cookies e política. Teste: `python3 tests/meta.py`.
- 2026-12-26: 22 preços confirmados pela tabela da Vibra de dezembro/2026 (menor valor promocional "a partir de" de cada empreendimento); 19 mudaram no site.
- 2026-12-26: 19 preços divergentes mapeados em `data/precos.json`; até a confirmação vale o maior (11 subiram). Tabela em `docs/PRECOS_A_CONFIRMAR.md`; `scripts/precos.mjs` aplica e a publicação confere.
- 2026-12-26: `scripts/textos.mjs` gera `llms-full.txt`, `ai.txt` e `humans.txt` depois do build; `build.mjs` não mudou.
- 2026-12-26: chave do IndexNow na raiz (`public/6434adb424144e3a979d9cbfa886909b.txt`, pública por definição do protocolo) para avisar o Bing das páginas.
- 2026-12-25: padrão MoreTegra/JDP adotado: 8 eventos, 24 variáveis, Consent V3, Clarity `zyp8p3nj51`, origem do lead na Greenn e política em `/politicadeprivacidade/`.
- 2026-12-25: badge do WhatsApp com cadastro obrigatório (formulário 49). A mensagem leva nome, motivo, página e endereço de origem.
- 2026-12-25: corretor Wagner, CRECI-SP 297.586-F; `formulario_ativo` e `indexar` ligados.
- 2026-12-25: formulário 49 da Greenn com faixa de renda obrigatória no campo `renda`; GTM-5ZBCMZTK e GA4 G-ESX9CLGCTV.
- 2026-12-25: páginas novas pelo Planejador do Google: `/minha-casa-minha-vida/`, `/apartamento-na-planta/` e `/regioes/zona-norte/`; títulos por preço, planta e endereço; ficha completa nos 100% vendidos.
- 2026-12-25: `publicado` dividido em `formulario_ativo` e `indexar`; aceite chega ao GTM antes do primeiro evento.
- 2026-12-23: domínio canônico definido: www.morevibraresidencial.com.br (sem www redireciona 308).
- 2026-12-23: primeira versão. 61 empreendimentos, 3 regiões, filtro por renda, plantas, consentimento, contrato Greenn e portão de validação.
