# Deportivo, etapa A — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Área Deportivo con partidos a mano: convocatoria con estados, mensaje para el DT, apoyo, planilla (fotos), asistencia, resultado/goles/tarjetas, suspensiones y asistencia propia en la ficha; más el apodo en la ficha.

**Architecture:** Lógica pura en `src/shared/matches.ts` (mensaje, orden, suspensiones, nombre visible), rutas Hono en `src/worker/routes/matches.ts` sobre D1 (migraciones 0011–0012) y R2 (`planillas/`), páginas React en `src/web/pages/Partidos.tsx` y `src/web/pages/Partido.tsx`.

**Tech Stack:** Hono, D1, R2, React 19 + react-router, Vitest (`@cloudflare/vitest-plugin` para worker, jsdom para web), zod.

**Spec:** `docs/superpowers/specs/2026-12-09-deportivo-design.md` (etapa A). Maquetas: `/mnt/project-files/club-futbol/capturas/deportivo/1..6`.

## Global Constraints

- Textos en español de Chile. Estilo vidrio actual; botones `.btn` claros con letra granate (no botones rellenos nuevos).
- Emojis y orden de la leyenda exactamente: `Voy partido ✅`, `No voy ❌`, `Por confirmar 🔜`, `Lesionado ♿`, `Trabajo ⚒️`, `Cuotas 💰`, `Suspendido 🟥`.
- Estados de convocatoria: `va` ✅, `no_va` ❌, `por_confirmar` 🔜 (por defecto), `trabajo` ⚒️.
- ♿ = jugador con `status='lesionado'`. 💰 = `fee.status==='atrasado'` (1 cuota vencida); no bloquea.
- 🟥 suspendido: 3 amarillas acumuladas en la temporada/categoría = 1 partido; roja = N partidos (N lo anota Fran; vacío = "esperando fallo de la liga", cuenta como suspendido).
- Arquero = `primary_position = 'AR'`.
- Resumen de partido jugado: asistencia solo "Asistencia · N jugadores" + nombres, nada más.
- Nombre visible = apodo; si no hay, primer nombre + inicial del primer apellido con punto ("David A.").
- Migraciones nuevas: `0011_apodo.sql`, `0012_partidos.sql`. No tocar prod: aplicar en prod solo con OK de Fran al publicar.
- `npm install` requiere `--legacy-peer-deps`.

## Review Focus

1. Jugador lesionado o suspendido con estado guardado `va`: no debe salir ✅ en el mensaje ni contarse en "van"; sale ♿ / 🟥.
2. Partido creado antes de que un jugador se inscriba en la categoría: abrir el partido no debe romperse; el jugador nuevo se agrega con "Agregar jugador" en la planilla, no aparece solo.
3. Mensaje con frase vacía, cancha vacía u hora de presentación vacía: no deja líneas vacías ni "undefined".
4. Subir planilla sin R2 (FILES ausente): 503 `almacenamiento_no_configurado`, el resto del partido funciona.
5. Dos partidos el mismo día en la categoría: suspensiones se ordenan por fecha y luego hora de partido, de forma estable.

---

### Task 1: Apodo en la ficha

**Files:**
- Create: `migrations/0011_apodo.sql` (`ALTER TABLE players ADD COLUMN nickname TEXT;`)
- Create: `src/shared/names.ts` → add `displayName`
- Modify: `src/shared/types.ts` (PlayerFields `nickname: string | null`), `src/shared/schemas.ts` (`nickname: opt` máx 40), `src/worker/db/players.ts` (`nickname` en `rowToPlayer` y `playerColumns`), `src/web/pages/JugadorForm.tsx` (campo "Apodo" junto a nombres, placeholder "Como lo conocen en el equipo"), `src/web/pages/Ficha.tsx` (Row "Apodo")
- Test: `test/web/names.test.ts`, `test/worker/players.test.ts`, `test/web/jugador-form.test.tsx`

**Interfaces:**
- Produces: `displayName(nickname: string | null | undefined, firstNames: string, lastNames: string): string`

- [ ] Test `displayName`: `('JP','Juan Pablo','Pérez Soto')→'JP'`; `(null,'David Ignacio','Araya López')→'David A.'`; `('  ','Iván','')→'Iván'`.
- [ ] Test worker: POST player con `nickname: ' Cheo '` → GET devuelve `'Cheo'`; sin apodo → `null`.
- [ ] Test form: escribir "Manu" en "Apodo" → body incluye `nickname: 'Manu'`.
- [ ] Implementar, correr `npx vitest run test/web/names.test.ts` y `npm test -- players` (PASS), commit.

### Task 2: Lógica pura del partido

**Files:**
- Create: `src/shared/matches.ts`
- Test: `test/shared/matches.test.ts`

**Interfaces:**
- Produces:
```ts
export type CallStatus = 'va' | 'no_va' | 'por_confirmar' | 'trabajo';
export type CallRow = { playerId: string; name: string; categoryName: string; kind: 'plantel' | 'apoyo';
  status: CallStatus; note: string | null; goalkeeper: boolean; injured: boolean; owes: boolean; suspended: boolean };
export type MatchInfo = { date: string; rival: string; presentationTime: string | null; kickoffTime: string | null; field: string | null; phrase: string | null };
export function effectiveMark(r: CallRow): '✅'|'❌'|'🔜'|'⚒️'|'♿'|'🟥'   // ♿ > 🟥 > estado
export function orderRows(rows: CallRow[]): CallRow[]                      // arqueros primero, luego name (localeCompare 'es')
export function countMarks(rows: CallRow[]): { va: number; no_va: number; por_confirmar: number; fuera: number } // fuera = ♿ + 🟥 + ⚒️
export function dtMessage(m: MatchInfo, rows: CallRow[]): string
export type CardEvent = { yellow: number; red: boolean; redGames: number | null };
export function suspensionAfter(history: CardEvent[]): { pendingGames: number; awaitingRuling: boolean; yellows: number }
export const LEGEND: string // las 7 líneas de Global Constraints unidas por \n
```

- [ ] Tests `dtMessage` (fecha `2026-12-12`, rival `Judiciales`, 8:45/9:30, cancha `3`, frase): primera línea `📆Sábado 12/12`; `🔜Presentación: 8:45 hrs | Partido: 9:30 hrs`; `🆚 JUDICIALES`; `🏟️Cancha N° 3`; lista `1. Manu Barraza 🥅 ✅`; deudor `Cheo 🔜 💰`; bloque `Apoyo dorados:` (minúscula de categoryName) con `2. Jaime ✅ (Por si faltan)`; termina con `LEGEND`. Con presentación/cancha/frase null esas líneas no aparecen (Review Focus 3); sin apoyo no hay bloque. Apoyo de dos categorías → dos bloques.
- [ ] Tests `effectiveMark`: injured+`va`→♿; suspended+`va`→🟥; normal→emoji del estado (Review Focus 1). `countMarks` no cuenta como `va` a lesionados/suspendidos.
- [ ] Tests `suspensionAfter` (cada elemento = un partido jugado de la categoría, en orden; antes de sumar las tarjetas de un partido se descuenta 1 fecha pendiente):
  - `[{1,f},{1,f}]` → `{pendingGames:0, yellows:2}`; `[{1},{1},{1}]` → `{pendingGames:1, yellows:0}`; luego `+[{0}]` → `pendingGames:0`.
  - roja con `redGames:2` → `pendingGames:2`; tras dos partidos → 0.
  - roja con `redGames:null` → `awaitingRuling:true` hasta que se anote N.
- [ ] Implementar, `npx vitest run test/shared/matches.test.ts` PASS, commit.

### Task 3: Tablas y API de partidos

**Files:**
- Create: `migrations/0012_partidos.sql`, `src/worker/routes/matches.ts`, `src/worker/db/matches.ts`
- Modify: `src/worker/index.ts` (montar `matches`), `src/worker/routes/files.ts` (regex de `/files/*` acepta `planillas`; `requireStorage` en rutas de fotos de planilla), `src/shared/schemas.ts`, `src/shared/types.ts`
- Test: `test/worker/matches.test.ts`

Esquema (`0012_partidos.sql`):
```sql
CREATE TABLE matches (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), season_id TEXT NOT NULL REFERENCES seasons(id),
  match_date TEXT NOT NULL, rival TEXT NOT NULL, presentation_time TEXT, kickoff_time TEXT, field TEXT, phrase TEXT,
  goals_for INTEGER, goals_against INTEGER, played INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX matches_cat ON matches(category_id, season_id, match_date);
CREATE TABLE match_players (match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE, player_id TEXT NOT NULL REFERENCES players(id),
  kind TEXT NOT NULL CHECK (kind IN ('plantel','apoyo')), status TEXT NOT NULL DEFAULT 'por_confirmar' CHECK (status IN ('va','no_va','por_confirmar','trabajo')),
  note TEXT, attended INTEGER NOT NULL DEFAULT 0, goals INTEGER NOT NULL DEFAULT 0, yellow INTEGER NOT NULL DEFAULT 0, red INTEGER NOT NULL DEFAULT 0, red_games INTEGER,
  PRIMARY KEY (match_id, player_id));
CREATE TABLE match_photos (id TEXT PRIMARY KEY, match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE, file_key TEXT NOT NULL, uploaded_at TEXT NOT NULL);
```

**Interfaces:**
- Consumes: `CallRow`, `suspensionAfter`, `displayName`, `getFeeProvider(env,today).getMany`.
- Produces (JSON):
  - `GET /api/matches?categoryId=` → `{ items: MatchListItem[] }`, `MatchListItem = { id, categoryId, categoryName, date, rival, kickoffTime, field, played, goalsFor, goalsAgainst, counts: {va,no_va,por_confirmar,fuera}, attended: number }`, orden: no jugados por fecha asc, jugados por fecha desc.
  - `POST /api/matches` body `{ categoryId, date, rival, presentationTime?, kickoffTime?, field?, phrase? }` → 201 `{ id }`; usa temporada actual; inserta `match_players` `plantel` para inscritos en (categoría, temporada) con `p.status <> 'baja'`.
  - `GET /api/matches/:id` → `MatchDetail = { match: MatchInfo & { id, categoryId, categoryName, played, goalsFor, goalsAgainst }, rows: (CallRow & { attended, goals, yellow, red, redGames, yellowsAfter: number })[], photos: {id,url}[] }`. `injured/owes/suspended` se calculan al leer; `suspended` = `pendingGames>0 || awaitingRuling` con historial de partidos jugados de la misma categoría/temporada **anteriores** a éste (orden `match_date, kickoff_time, created_at`; Review Focus 5). `yellowsAfter` = `yellows` incluyendo este partido.
  - `PUT /api/matches/:id` datos del partido (mismo body que POST sin categoryId).
  - `PUT /api/matches/:id/players/:playerId` `{ status?, note? }`.
  - `POST /api/matches/:id/support` `{ playerId, note? }` → agrega `apoyo` (409 `ya_esta` si existe). `DELETE /api/matches/:id/players/:playerId` solo para `apoyo`.
  - `PUT /api/matches/:id/sheet` `{ goalsFor, goalsAgainst, players: { playerId, goals, yellow, red, redGames }[] }` → marca `played=1`; `attended=1` para los listados (agrega fila `apoyo` si el jugador no estaba; Review Focus 2) y `0` para el resto.
  - `POST /api/matches/:id/photos` (imagen jpeg/png/webp ≤10MB, key `planillas/<matchId>/<uuid>`) → 201 `{ id, url }`; `DELETE /api/match-photos/:id`.
  - `DELETE /api/matches/:id` (borra fotos en R2).
  - `GET /api/players/:id/sports` → `{ seasonName, played: number, total: number, goals, yellow, red, suspended: boolean }` (total = partidos jugados de su categoría principal en la temporada actual).

- [ ] Tests (crear jugadores e inscribirlos con helpers existentes): POST crea filas solo para inscritos activos; GET marca `injured` para lesionado, `owes` con cuota vencida (usar flujo de `fees-integration.test.ts`), `goalkeeper` para `AR`; PUT estado; apoyo agrega y 409 al repetir; sheet guarda asistencia y aparece `attended` en lista; 3 amarillas en tres partidos jugados → cuarto partido `suspended:true`, quinto `false`; roja sin N → suspendido; foto sube y se descarga, y sin FILES devuelve 503 (Review Focus 4, mismo patrón que `files.test.ts`); `/players/:id/sports` cuenta jugados/total.
- [ ] Implementar, `npm test -- matches` PASS, `npm test` completo PASS, commit.

### Task 4: Área Deportivo en la cabecera

**Files:**
- Modify: `src/web/components/ClubHeader.tsx`, `src/web/styles.css`, `src/web/main.tsx`
- Test: `test/web/club-header.test.tsx`

- [ ] Tests: `areaFor('/deportivo')==='Deportivo'`; submenú Deportivo = `Partidos` (`/deportivo`); `sectionFor`: `/deportivo`→`Partidos`, `/deportivo/partidos/nuevo`→`Nuevo partido`, `/deportivo/partidos/:id`→`Partido`, `/deportivo/partidos/:id/mensaje`→`Mensaje del partido`, `/deportivo/partidos/:id/planilla`→`Planilla`; nav superior tiene 3 enlaces.
- [ ] CSS: con 3 áreas el nombre del club no debe quedar en "C…" a 390px: en `max-width: 480px` ocultar `.club-section` y dejar `.club-name` completo (reducir padding de `.club-nav a`). Verificar con captura Playwright iPhone 14.
- [ ] Rutas en `main.tsx` para las páginas de la Task 5 y 6. Commit.

### Task 5: Lista y nuevo partido

**Files:**
- Create: `src/web/pages/Partidos.tsx` (default `Partidos`, export `NuevoPartido`, `EditarPartido`)
- Modify: `src/web/api.ts` (grupo `matches` con un método por endpoint de la Task 3, `players.sports`)
- Test: `test/web/partidos.test.tsx`

Maquetas 1 y 4. Filtro de categoría (recordado en `localStorage` `deportivo.categoryId`), "Próximo" (primer no jugado) con chips de conteo, "Jugados" con marcador `3 – 1` + G/E/P (chip verde/gris/rojo). Formulario: categoría (picks), rival, fecha, cancha, presentación, partido (`type=time`), frase.

- [ ] Tests: lista muestra próximo y jugado con `3 – 1`; formulario envía body correcto y navega a `/deportivo/partidos/<id>`; rival vacío muestra error y no envía.
- [ ] Implementar, `npm run test:web -- partidos` PASS, commit.

### Task 6: Partido: convocatoria, mensaje, planilla y resumen

**Files:**
- Create: `src/web/pages/Partido.tsx` (default `Partido`, exports `MensajePartido`, `PlanillaPartido`)
- Test: `test/web/partido.test.tsx`

Maquetas 2, 3, 5, 6.
- `Partido`: si `played=0` → convocatoria (encabezado, conteos, filas con 4 botones `aria-pressed`, ♿/🟥 bloqueados, chip 💰, bloque apoyo con buscador de jugadores de otras categorías vía `api.players.list({ q })`, barra "Ver mensaje" / "WhatsApp" y enlace "Cargar planilla"). Si `played=1` → resumen: marcador con escudo del club, Ganado/Empatado/Perdido, Goles (⚽ repetido), Tarjetas (🟨 con "Nª amarilla" usando `yellowsAfter`; 🟥 con "Suspendido N partidos" o "Esperando fallo de la liga"), "Asistencia · N jugadores" + chips, miniatura planilla, botones "Editar planilla" y "Compartir resumen" (texto simple de resultado+goles por WhatsApp).
- `MensajePartido`: `<pre>` con `dtMessage`, "Copiar" (`navigator.clipboard.writeText`) y "Abrir WhatsApp" (`https://wa.me/?text=`).
- `PlanillaPartido`: fotos (input `accept="image/*" capture="environment"` con `FileInput`), marcador, lista prellenada (si no jugado: `va` + apoyo `va`; si jugado: `attended`) con casilla y contadores ⚽ 🟨 y casilla 🟥 + "fechas" (vacío = esperando fallo), "＋ Agregar jugador", Guardar → `PUT sheet` y vuelve al resumen.

- [ ] Tests: tocar ✅ llama `PUT .../players/:pid` con `{status:'va'}`; lesionado sin botones; mensaje contiene `🆚 JUDICIALES` y botón WhatsApp con `wa.me/?text=`; planilla prellena con los `va`, desmarcar uno y guardar envía players sin él; resumen muestra `Asistencia · 13 jugadores` y no muestra quién no fue.
- [ ] Implementar, `npm run test:web -- partido` PASS, commit.

### Task 7: Asistencia propia en la ficha

**Files:**
- Modify: `src/web/pages/Ficha.tsx`
- Test: `test/web/ficha.test.tsx`

- [ ] Test: con `GET /api/players/:id/sports` → `{played:14,total:16,goals:3,yellow:1,red:0,suspended:false,seasonName:'2026'}` la ficha muestra chip `14 de 16 partidos` y `3 goles`; con `suspended:true` chip `Suspendido`; si el endpoint falla, la ficha se ve igual sin esos chips.
- [ ] Implementar (llamada independiente, no bloquea la ficha), test PASS, commit.

### Task 8: Verificación y preview

- [ ] `npm test` y `npm run test:web` completos PASS; `npx tsc --noEmit` sin errores; `npm run build` OK.
- [ ] Levantar `wrangler dev` local con migraciones locales, sembrar datos (adaptar `/mnt/project-files/club-futbol/simulacion/seed.mjs` con 2 partidos, uno jugado con 3 amarillas acumuladas), capturas iPhone 14 a `capturas/deportivo/app-*.png` para preview de Fran.
- [ ] PR a `main` con capturas; publicar (merge + migraciones 0011–0012 en prod) solo con OK de Fran.
