# Medição: o que a Vibra usa e o que vamos adotar

Leitura do contêiner público GTM-MHBH3GP em 23/12/2026. Serve de referência de cobertura. **Nenhum ID da Vibra entra neste site**: os dados iriam para as contas dela, sujariam a medição dela e não dariam público nem conversão para nós. `scripts/validate.mjs` barra esses IDs.

| Ferramenta observada | Papel | Adoção no MoreVibra |
|---|---|---|
| GA4 (eventos generate_lead, Simulador, simule_agora_click, click_whatsapp, conversation_started) | Funil | Fase 1, propriedade própria |
| Google Ads: 2 contas, conversão, remarketing, conversões otimizadas | Mídia | Fase 1, conta própria |
| Pixel da Meta | Mídia e públicos | Fase 1, pixel próprio |
| Microsoft Clarity e Hotjar | Mapa de calor | Fase 1, só Clarity |
| TikTok | Mídia | Fase 2, quando houver campanha |
| Pinterest, Spotify, OpenAI | Mídia | Não adotar sem campanha |
| Floodlight, Zapier e outros endpoints | Integrações dela | Não se aplica |

## Contêiner GTM-5ZBCMZTK no padrão dos sites (25/12/2026)
Base: JDP V7 (base de importação definida em 12/12/2026), com os acréscimos das versões atuais: `user_data` em hash e `contact_channel` no `generate_lead`, `offer_name` na tentativa de envio e prioridade 100 na tag nativa.

- GA4 G-ESX9CLGCTV · Clarity zyp8p3nj51 · 15 tags, 12 acionadores, 26 variáveis, 4 modelos de consentimento.
- Eventos: `mv_page_view` (page_view), `mv_section_click`, `mv_catalog_filter`, `mv_catalog_search`, `mv_intent`, `mv_form_start`, `mv_form_submit_attempt`, `mv_lead_success` (generate_lead).
- Só dispara em `www.morevibraresidencial.com.br` e depois do aceite. `generate_lead` só em `/obrigado/`, uma vez por cadastro confirmado.
- Nenhum evento leva nome, texto digitado ou renda. E-mail e telefone só em hash, com a autorização específica do banner.
- Não veio do MoreTegra: Pixel da Meta e servidor próprio (`t.moretegra.com.br`). Precisam de um pixel definido para este site.

## Origem do lead
Sempre vão à Greenn: `project_name` (empreendimento ou página), `form_placement` (`form_49` ou `whatsapp_modal`) e `intent_type` (motivo ou botão clicado). UTMs, página de entrada, IDs do GA4 e cliques de anúncio só vão com o aceite correspondente.

## Meta: Pixel no navegador e gateway no servidor (ligado em 26/12/2026; interruptor `medicao.gateway.ativo`)
- `src/runtime/gateway-meta.js` veio do MoreTegra. O mesmo `event_id` vai para o Pixel (`eventID`, no GTM) e para o gateway; a Meta conta uma vez só.
- PageView, ViewContent (página de empreendimento), Contact (WhatsApp) e Lead (só em `/obrigado/`, depois da confirmação da Greenn).
- Aceite dado antes de o aviso citar a Meta não vale para ela: o banner volta e nada é enviado até a pessoa confirmar.
- O ID do Pixel não entra neste repositório: fica no GTM e no segredo do gateway.
