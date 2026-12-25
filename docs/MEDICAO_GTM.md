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

## Eventos deste site (dataLayer)
`mv_page_view`, `mv_intent`, `mv_catalog_filter`, `mv_catalog_search`, `mv_form_start`, `mv_form_submit_attempt`, `mv_lead_success`.
Conversão principal: só `mv_lead_success`, emitido em `/obrigado/` depois do ACK da Greenn. No GTM: `mv_lead_success` → GA4 `generate_lead`.

O GTM só é baixado após o aceite. `ad_user_data` fica negado: enviar e-mail ou telefone às plataformas exige aceite próprio, ainda não implementado.

## Contêiner GTM-5ZBCMZTK (25/12/2026)
GA4 G-ESX9CLGCTV. Uma tag do Google (dispara em `mv_page_view`, que gera o page_view) e seis eventos. Todas exigem `analytics_storage`. Nenhum evento leva nome, e-mail, telefone ou renda.
