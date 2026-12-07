# Club · Módulo de jugadores

Ficha del jugador del club: plantel, categorías por temporada, períodos en el club, documentos, consentimientos, nómina e importación desde Excel.

- **Backend:** Cloudflare Worker (Hono) + D1 (datos) + R2 (fotos y documentos), detrás de Cloudflare Access.
- **Frontend:** React + Vite, pensado para celular e instalable como app.
- Diseño: <https://claude.ai/artifact/SP3oiyiLYhVKu8oUv59a9H> · Plan: `docs/superpowers/plans/2026-12-07-ficha-jugador.md`

## Desarrollo local

```bash
npm install --legacy-peer-deps
echo "DEV_AUTH_BYPASS=1" > .dev.vars          # solo local: salta el login
npx wrangler d1 migrations apply club-futbol --local
npm run build && npx wrangler dev             # http://localhost:8787
```

Pruebas: `npm test` (API) y `npm run test:web` (pantallas).

## Puesta en marcha en Cloudflare

1. `npx wrangler d1 create club-futbol` y copiar el `database_id` en `wrangler.jsonc`.
2. `npx wrangler r2 bucket create club-futbol-files`
3. `npx wrangler d1 migrations apply club-futbol --remote`
4. `npm run build && npx wrangler deploy`
5. En Cloudflare Zero Trust → Access → Applications: crear una aplicación *self-hosted* para la URL publicada, con una política que permita el correo del encargado (login con código por correo). Copiar el *Application Audience (AUD)* a `ACCESS_AUD` y el dominio del equipo (`<equipo>.cloudflareaccess.com`) a `ACCESS_TEAM_DOMAIN` en `wrangler.jsonc`, y volver a desplegar.

Nunca configures `DEV_AUTH_BYPASS` en producción.

## Conexión con otros módulos

- **Pagos:** implementar `FeeStatusProvider` en `src/worker/fees.ts`; la ficha y el plantel muestran el estado de cuotas que entregue.
- **Partidos / lesiones / entrenamientos:** referencian `players.id`. Los jugadores nunca se borran (la baja es un estado).

## Logo y nombre del club

El nombre está en `src/web/club.ts` y el escudo en `public/club/logo.svg` (se puede cambiar por un PNG y actualizar la ruta en `club.ts`).
