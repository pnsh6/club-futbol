# Club · Módulo de jugadores

Ficha del jugador del club: plantel, categorías por temporada, períodos en el club, documentos, consentimientos, nómina e importación desde Excel.

- **Backend:** Cloudflare Worker (Hono) + D1 (datos) + R2 (fotos y documentos), con ingreso propio (RUT + clave de 4 números) y permisos por perfil y categoría (`src/shared/access.ts`).
- **Frontend:** React + Vite, pensado para celular e instalable como app.
- Diseño: <https://claude.ai/artifact/SP3oiyiLYhVKu8oUv59a9H> · Plan: `docs/superpowers/plans/2026-12-07-ficha-jugador.md`

## Desarrollo local

```bash
npm install --legacy-peer-deps
echo "DEV_AUTH_BYPASS=1" > .dev.vars          # solo local: sin cookie entra como super usuario
npx wrangler d1 migrations apply club-futbol --local
npm run build && npx wrangler dev             # http://localhost:8787
```

Pruebas: `npm test` (API) y `npm run test:web` (pantallas).

## Puesta en marcha en Cloudflare

1. `npx wrangler d1 create club-futbol` y copiar el `database_id` en `wrangler.jsonc`.
2. `npx wrangler r2 bucket create club-futbol-files`
3. `npx wrangler d1 migrations apply club-futbol --remote`
4. `npm run build && npx wrangler deploy`
5. Crear el primer super usuario directo en D1 (`users`, role `admin`) con un código de invitación; desde ahí, el resto de usuarios se crean en Administración › Usuarios.

Nunca configures `DEV_AUTH_BYPASS` en producción.

## Conexión con otros módulos

- **Pagos:** implementar `FeeStatusProvider` en `src/worker/fees.ts`; la ficha y el plantel muestran el estado de cuotas que entregue.
- **Partidos / lesiones / entrenamientos:** referencian `players.id`. Los jugadores nunca se borran (la baja es un estado).

## Logo y nombre del club

El nombre está en `src/web/club.ts` y el escudo en `public/club/logo.png`.
