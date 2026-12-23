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
1. Preencher `site.config.json` (corretor, CRECI, telefone, `greenn.form_id`, controlador e e-mail de privacidade, domínio, GTM).
2. Resolver `docs/DIVERGENCIAS_ORIGEM_2026-12-23.md`.
3. Trocar `publicado` para `true`. O build falha se faltar algum campo obrigatório; até lá, toda página é `noindex` e o formulário não envia.

Todo janeiro: revisar os limites HIS/HMP no decreto do ano. O build avisa.

## Changelog
- 2026-12-23: domínio canônico definido: www.morevibraresidencial.com.br (sem www redireciona 308).
- 2026-12-23: primeira versão. 61 empreendimentos, 3 regiões, filtro por renda, plantas, consentimento, contrato Greenn e portão de validação.
