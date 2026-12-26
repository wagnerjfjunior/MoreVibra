# Preços a confirmar com a Vibra

Gerado por `scripts/precos.mjs` a partir de `data/precos.json`. Não editar à mão.

Coleta: 23/12/2026. Pendentes: 0 de 22. Até a confirmação, o site publica o maior valor.
O texto legal é o menor preço das unidades HIS, não do prédio todo.

| Empreendimento | Vitrine | Texto legal | Publicado | Mudou em relação à vitrine? | Situação |
|---|---|---|---|---|---|
| Vibra Nações Unidas | R$ 336.700 | R$ 274.900 | **R$ 278.700** | Sim, −R$ 58.000 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Parque Cidade Universitária | R$ 279.900 | Sem divergência | **R$ 294.589** | Sim, +R$ 14.689 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Vista Butantã | R$ 229.900 | R$ 236.000 | **R$ 237.900** | Sim, +R$ 8.000 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Rio Bonito | R$ 284.900 | R$ 239.900 | **R$ 279.000** | Sim, −R$ 5.900 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Conselheiro Carrão | R$ 239.900 | R$ 249.700 | **R$ 234.900** | Sim, −R$ 5.000 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Paes de Barros | R$ 309.900 | R$ 239.900 | **R$ 314.600** | Sim, +R$ 4.700 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Mooca | R$ 269.900 | R$ 308.400 | **R$ 265.600** | Sim, −R$ 4.300 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Jardim Bonfiglioli | R$ 239.500 | R$ 237.900 | **R$ 237.500** | Sim, −R$ 2.000 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Parque Vila Prudente | R$ 229.900 | R$ 223.700 | **R$ 227.900** | Sim, −R$ 2.000 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Estação Vila Prudente | R$ 249.900 | R$ 259.400 | **R$ 251.400** | Sim, +R$ 1.500 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Estação São Mateus | R$ 247.900 | R$ 236.000 | **R$ 246.900** | Sim, −R$ 1.000 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Belenzinho | R$ 239.900 | Sem divergência | **R$ 239.000** | Sim, −R$ 900 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Vila Romana | R$ 233.500 | R$ 249.000 | **R$ 234.300** | Sim, +R$ 800 | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Estação Campo Limpo | R$ 249.900 | R$ 265.000 | **R$ 249.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Estação Giovanni | R$ 229.900 | R$ 249.900 | **R$ 229.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Estação Vila Sônia | R$ 292.900 | R$ 274.900 | **R$ 292.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Marechal Tito | R$ 249.900 | R$ 264.200 | **R$ 249.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Origem Mooca | R$ 229.900 | R$ 239.900 | **R$ 229.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Parque Vila Sônia | R$ 227.900 | R$ 235.000 | **R$ 227.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Sabará | R$ 277.900 | R$ 289.900 | **R$ 277.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Veleiros | R$ 284.900 | R$ 274.900 | **R$ 284.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |
| Vibra Reserva Marajoara | R$ 229.900 | Sem divergência | **R$ 229.900** | Não | Confirmado em 04/12/2026: tabela da Vibra de dezembro/2026, preço promocional a partir de |

## Quando o preço correto chegar
1. Em `data/precos.json`, trocar `"confirmado": null` por `{ "preco": 000000, "data": "AAAA-MM-DD", "fonte": "tabela da Vibra" }`.
2. Rodar `node scripts/precos.mjs` e publicar. O preço confirmado passa a valer, seja maior ou menor.
