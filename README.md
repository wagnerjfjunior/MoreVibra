# MoreVibra

Portal independente de corretagem com os empreendimentos Vibra em São Paulo, no padrão RESF do MoreNumTegra. Site estático, sem dependências.

    npm run build && npm run validate && npm run serve   # http://localhost:8090

| Onde | O quê |
|---|---|
| `site.config.json` | Domínio, corretor, CRECI, WhatsApp, Greenn, GTM e limites HIS/HMP. `null` = recurso desligado |
| `data/empreendimentos.json` | Fatos por empreendimento, com fonte, data e alertas |
| `scripts/build.mjs` | Molde único de todas as páginas |
| `scripts/validate.mjs` | Portão: links, FAQ = JSON-LD, 4 fatos, preços, IDs e marcas de terceiros |
| `scripts/extract_vibra.py` → `normalize_vibra.py` → `media.py` | Atualização a partir da origem |
| `docs/` | Medição e divergências |

## Publicar
Duas chaves em `site.config.json`, cada uma com seu portão no `validate`:

| Chave | Efeito | Exige |
|---|---|---|
| `formulario_ativo` | O formulário envia para a Greenn no domínio oficial | `greenn.form_id`, `privacidade.controlador`, `privacidade.email` |
| `indexar` | Tira o `noindex`, abre o robots e gera o sitemap | `formulario_ativo`, `corretor.nome`, `corretor.creci` |

Antes de indexar, resolver `docs/DIVERGENCIAS_ORIGEM_2026-12-23.md`. Depois, enviar o sitemap no Search Console.
GTM: `docs/gtm/` guarda o contêiner importável; para outro site, trocar o ID do GA4 e do contêiner.
Faixas de renda do formulário (`rendas`) e do Minha Casa, Minha Vida (`mcmv`) também ficam no config.

Todo janeiro: revisar os limites HIS/HMP no decreto do ano. O build avisa.

## Changelog
- 2026-12-25: formulário 49 da Greenn com faixa de renda obrigatória no campo `renda`; GTM-5ZBCMZTK e GA4 G-ESX9CLGCTV.
- 2026-12-25: páginas novas pelo Planejador do Google: `/minha-casa-minha-vida/`, `/apartamento-na-planta/` e `/regioes/zona-norte/`; títulos por preço, planta e endereço; ficha completa nos 100% vendidos.
- 2026-12-25: `publicado` dividido em `formulario_ativo` e `indexar`; aceite chega ao GTM antes do primeiro evento.
- 2026-12-23: domínio canônico definido: www.morevibraresidencial.com.br (sem www redireciona 308).
- 2026-12-23: primeira versão. 61 empreendimentos, 3 regiões, filtro por renda, plantas, consentimento, contrato Greenn e portão de validação.
