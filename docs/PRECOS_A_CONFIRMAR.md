# Preços a confirmar com a Vibra

Gerado por `scripts/precos.mjs` a partir de `data/precos.json`. Não editar à mão.

Coleta: 23/12/2026. Pendentes: 19 de 19. Até a confirmação, o site publica o maior valor.
O texto legal é o menor preço das unidades HIS, não do prédio todo.

| Empreendimento | Vitrine | Texto legal | Publicado | Mudou? | Situação |
|---|---|---|---|---|---|
| Vibra Paes de Barros | R$ 309.900 | R$ 239.900 | **R$ 309.900** | Não | A confirmar |
| Vibra Nações Unidas | R$ 336.700 | R$ 274.900 | **R$ 336.700** | Não | A confirmar |
| Vibra Rio Bonito | R$ 284.900 | R$ 239.900 | **R$ 284.900** | Não | A confirmar |
| Vibra Mooca | R$ 269.900 | R$ 308.400 | **R$ 308.400** | Sim, +R$ 38.500 | A confirmar |
| Vibra Estação Giovanni | R$ 229.900 | R$ 249.900 | **R$ 249.900** | Sim, +R$ 20.000 | A confirmar |
| Vibra Estação Vila Sônia | R$ 292.900 | R$ 274.900 | **R$ 292.900** | Não | A confirmar |
| Vibra Vila Romana | R$ 233.500 | R$ 249.000 | **R$ 249.000** | Sim, +R$ 15.500 | A confirmar |
| Vibra Estação Campo Limpo | R$ 249.900 | R$ 265.000 | **R$ 265.000** | Sim, +R$ 15.100 | A confirmar |
| Vibra Marechal Tito | R$ 249.900 | R$ 264.200 | **R$ 264.200** | Sim, +R$ 14.300 | A confirmar |
| Vibra Sabará | R$ 277.900 | R$ 289.900 | **R$ 289.900** | Sim, +R$ 12.000 | A confirmar |
| Vibra Estação São Mateus | R$ 247.900 | R$ 236.000 | **R$ 247.900** | Não | A confirmar |
| Vibra Origem Mooca | R$ 229.900 | R$ 239.900 | **R$ 239.900** | Sim, +R$ 10.000 | A confirmar |
| Vibra Veleiros | R$ 284.900 | R$ 274.900 | **R$ 284.900** | Não | A confirmar |
| Vibra Conselheiro Carrão | R$ 239.900 | R$ 249.700 | **R$ 249.700** | Sim, +R$ 9.800 | A confirmar |
| Vibra Estação Vila Prudente | R$ 249.900 | R$ 259.400 | **R$ 259.400** | Sim, +R$ 9.500 | A confirmar |
| Vibra Parque Vila Sônia | R$ 227.900 | R$ 235.000 | **R$ 235.000** | Sim, +R$ 7.100 | A confirmar |
| Vibra Parque Vila Prudente | R$ 229.900 | R$ 223.700 | **R$ 229.900** | Não | A confirmar |
| Vibra Vista Butantã | R$ 229.900 | R$ 236.000 | **R$ 236.000** | Sim, +R$ 6.100 | A confirmar |
| Vibra Jardim Bonfiglioli | R$ 239.500 | R$ 237.900 | **R$ 239.500** | Não | A confirmar |

## Quando o preço correto chegar
1. Em `data/precos.json`, trocar `"confirmado": null` por `{ "preco": 000000, "data": "AAAA-MM-DD", "fonte": "tabela da Vibra" }`.
2. Rodar `node scripts/precos.mjs` e publicar. O preço confirmado passa a valer, seja maior ou menor.
