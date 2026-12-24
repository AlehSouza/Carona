# Carona

Plataforma de mobilidade urbana com três interfaces sobre o mesmo backend.

| Pasta | O que é | Porta |
| --- | --- | --- |
| `apps/passenger` | App do passageiro (Expo: iOS, Android e web) | 8081 |
| `apps/driver` | App do motorista (Expo: iOS, Android e web) | 8082 |
| `apps/admin` | Painel administrativo (Next.js) | 3001 |
| `apps/api` | API NestJS, PostgreSQL (Prisma), Redis e Socket.IO | 3333 |
| `packages/shared` | Regras de negócio, tipos e validações usados por todos | |
| `packages/mobile` | Componentes, mapa e telas comuns aos dois apps | |

## Rodar

Precisa de Node 22.13 ou mais novo, PostgreSQL 17 e Redis (com Docker: `npm run infra:up`).

```sh
npm install
npm run setup                # cria apps/api/.env, o banco e os dados fictícios
npm run build                # API e painel
npm run start -w @carona/api
npm run web:build            # exporta os dois apps para navegador
npm run web:passenger        # http://localhost:8081
npm run web:driver           # http://localhost:8082
npm run start -w @carona/admin    # http://localhost:3001
npm run demo:drivers         # opcional: motoristas-robô que aceitam corridas
```

Para desenvolver no celular com o Expo: `npm run dev:api` e `npm run dev:passenger` ou `npm run dev:driver`.

## Contas fictícias

Senha de todas: `carona123`. `passageiro@demo.carona`, `motorista@demo.carona`, `admin@demo.carona`.
Só existem com o seed de demonstração e não devem ir para produção.

## Temas

Escuro (padrão, preto absoluto) e claro, cada um com uma versão para daltonismo, mais quatro tamanhos de fonte. As cores dos três produtos ficam em `packages/shared/src/themes.ts`, e um teste garante o contraste mínimo de 4,5:1.
- Segurança: botão que abre o telefone no 190 e avisa o painel, link público para acompanhar a corrida, contatos de confiança e código de embarque opcional.
- Reserva de corrida para até 30 dias, com preço garantido. A busca por motorista começa 10 minutos antes (`RESERVATION_LEAD_MIN`).
- Alertas de trânsito avisados só por motoristas e vistos também pelos passageiros, em tempo real. Cada um entra no mapa quando 10 motoristas diferentes avisam (`ROAD_ALERT_MIN_REPORTS`). Rota no Waze pelo app do motorista.

## O que é simulado

- **Pagamentos**: nenhum valor é cobrado. O gateway real entra em `apps/api/src/payments`.
- **GPS**: com `DEMO_MODE=true`, o app do motorista pode andar sozinho pela rota. Fora de `localhost`, o navegador só libera o GPS real em HTTPS.
- **Mapas**: sem `MAPBOX_TOKEN`, a API usa os servidores públicos do OpenStreetMap, que servem só para desenvolvimento.
