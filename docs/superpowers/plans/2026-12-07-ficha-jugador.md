# Módulo de jugadores (ficha del jugador): plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una aplicación web, usable en celular y computador, donde el encargado del club registra y consulta las fichas de los jugadores, sus categorías por temporada, períodos en el club, documentos y consentimientos.

**Architecture:** Un solo Cloudflare Worker con Hono sirve la API (`/api/*`) y los archivos estáticos del frontend (Workers Static Assets). Los datos van en D1 (SQLite) y los archivos (fotos, documentos) en R2. Todo queda detrás de Cloudflare Access; el Worker además valida el JWT de Access. El frontend es React + Vite, pensado primero para el celular e instalable (manifest PWA).

**Tech Stack:** TypeScript, Cloudflare Workers, Hono, D1, R2, Cloudflare Access, `jose` (JWT), `zod` (validación), React 19 + React Router + Vite, `xlsx` de SheetJS (tarball oficial `https://cdn.sheetjs.com/`, no el paquete de npm, que está desactualizado), Vitest con `@cloudflare/vitest-pool-workers` para la API y jsdom + Testing Library para el frontend.

**Spec:** [Diseño: Ficha del jugador](https://claude.ai/artifact/SP3oiyiLYhVKu8oUv59a9H) (aprobado por Fran el 2026-12-07).

## Global Constraints

- Interfaz en español de Chile. Identificadores de código en inglés.
- Un jugador **nunca se borra**: no existe `DELETE /api/players/:id`. La baja es un estado.
- RUT obligatorio, único, validado con dígito verificador (módulo 11); se guarda normalizado `12345678-5` (sin puntos, DV en mayúscula).
- Menor de 18 años (a la fecha de hoy) → al menos un apoderado obligatorio al guardar.
- Una sola categoría **principal** por jugador y temporada; adicionales sin límite. Las categorías se **seleccionan** a mano: el sistema nunca asigna categorías.
- Una sola posición principal; las secundarias no pueden repetir la principal.
- Estado de cuotas: solo lectura, viene del futuro módulo de pagos; mientras no exista, `sin_informacion` ("sin información").
- Documentos "por vencer" = vencen dentro de los próximos **30 días** (inclusive).
- Fotos y documentos en R2, nunca en D1.
- Toda ruta `/api/*` exige identidad válida de Cloudflare Access.
- Todas las fechas son `YYYY-MM-DD` en hora de Chile (`America/Santiago`); las funciones de fechas reciben `today` como parámetro para poder probarlas.
- Pantallas mobile-first: todo debe usarse cómodo a 375 px de ancho.
- Fuera de alcance: lesiones, partidos, convocatorias, entrenamientos, registro de pagos, cuerpo técnico/staff, tallas, registro de cambios.

## Review Focus

1. **RUT escrito de muchas formas** ("12.345.678-5", "12345678-5", "123456785", "10.000.013-k"): todas deben aceptarse y normalizarse igual; un RUT duplicado escrito distinto debe dar 409. → test en Task 1 y Task 4.
2. **Jugador que cumple 18 años:** quien era menor y ya cumplió 18 no debe seguir obligado a tener apoderado; el cálculo usa `today`, no la fecha de creación. → test en Task 1 (`isMinor`) y Task 4.
3. **Reingreso tras una baja:** dar de baja y luego reactivar no debe dejar dos períodos abiertos ni perder el anterior. → test en Task 5.
4. **Cambiar la categoría principal:** marcar otra categoría como principal en la misma temporada debe reemplazar la anterior, no fallar por el índice único. → test en Task 6.
5. **Importación de Excel con filas malas o RUT repetidos dentro del mismo archivo:** no debe insertar nada a medias; debe reportar fila y motivo. → test en Task 9.

---

## Estructura de archivos

```
club-futbol/
  wrangler.jsonc                 # Worker, assets, binding DB (D1), FILES (R2), vars
  package.json  tsconfig.json  vite.config.ts  vitest.config.ts  vitest.web.config.ts
  migrations/0001_init.sql       # esquema completo
  migrations/0002_seed.sql       # posiciones por defecto, temporada 2027 actual, categoría "Primera adulta"
  src/shared/                    # código puro usado por worker y web
    rut.ts  dates.ts  positions.ts  types.ts  schemas.ts
  src/worker/
    index.ts                     # app Hono, monta rutas, middleware auth
    auth.ts                      # validación JWT de Access
    fees.ts                      # FeeStatusProvider (null provider)
    routes/catalog.ts            # categorías, temporadas, posiciones
    routes/players.ts            # CRUD ficha, estado, períodos, apoderados
    routes/enrollments.ts        # categorías del jugador por temporada
    routes/files.ts              # foto, documentos, descarga
    routes/rosters.ts            # nómina
    routes/import.ts             # importación
    db/players.ts                # SQL de jugadores (lectura completa, listado con filtros)
  src/web/
    main.tsx  api.ts  styles.css
    pages/Plantel.tsx  Ficha.tsx  JugadorForm.tsx  Catalogo.tsx  Importar.tsx  NominaPrint.tsx
    components/PitchSelector.tsx  PitchView.tsx  GuardiansEditor.tsx  EnrollmentsEditor.tsx  DocumentsPanel.tsx
    lib/xlsx.ts                  # mapeo filas ↔ Excel (puro)
  public/manifest.webmanifest  public/icons/*
  test/shared/*.test.ts  test/worker/*.test.ts  test/web/*.test.tsx
```

---

### Task 1: Proyecto base y utilidades puras (RUT, fechas, posiciones)

**Files:**
- Create: `package.json`, `tsconfig.json`, `wrangler.jsonc` (sin bindings aún), `vitest.config.ts` (proyecto `shared` con entorno node), `src/shared/rut.ts`, `src/shared/dates.ts`, `src/shared/positions.ts`
- Test: `test/shared/rut.test.ts`, `test/shared/dates.test.ts`, `test/shared/positions.test.ts`

**Interfaces:**
- Produces:
  - `normalizeRut(input: string): string | null` → `"12345678-5"` o `null` si es inválido
  - `isValidRut(input: string): boolean`
  - `ageOn(birthDate: string, today: string): number`
  - `isMinor(birthDate: string, today: string): boolean` (edad < 18)
  - `type Period = { joinedOn: string; leftOn: string | null }`
  - `seniorityMonths(periods: Period[], today: string): number` (meses completos, sumando períodos; período abierto llega hasta `today`)
  - `formatSeniority(months: number, periodCount: number): string`
  - `type ExpiryState = 'vencido' | 'por_vencer' | 'vigente' | 'sin_vencimiento'`
  - `expiryState(expiresOn: string | null, today: string): ExpiryState`
  - `type PositionMark = 'principal' | 'secundaria'`
  - `type PositionMarks = Record<string, PositionMark>` (clave = código de posición)
  - `cyclePosition(marks: PositionMarks, code: string): PositionMarks`

- [ ] **Step 1: Inicializar proyecto** (`npm init`, TypeScript, Vitest, Wrangler). Verificar: `npx vitest --version` imprime versión.

- [ ] **Step 2: Escribir tests que fallan**

```ts
// rut.test.ts
expect(normalizeRut('12.345.678-5')).toBe('12345678-5');
expect(normalizeRut('123456785')).toBe('12345678-5');
expect(normalizeRut('10.000.013-k')).toBe('10000013-K');
expect(normalizeRut('10000004-0')).toBe('10000004-0');
expect(normalizeRut('12.345.678-4')).toBeNull();
expect(normalizeRut('abc')).toBeNull();
expect(isValidRut('11.111.111-1')).toBe(true);

// dates.test.ts
expect(ageOn('2008-12-08', '2026-12-07')).toBe(17);
expect(isMinor('2008-12-08', '2026-12-07')).toBe(true);
expect(isMinor('2008-12-07', '2026-12-07')).toBe(false);
const p = [{ joinedOn: '2020-01-15', leftOn: '2022-03-10' }, { joinedOn: '2024-05-01', leftOn: null }];
expect(seniorityMonths(p, '2026-12-07')).toBe(56);
expect(formatSeniority(56, 2)).toBe('4 años y 8 meses en el club, en 2 períodos');
expect(formatSeniority(12, 1)).toBe('1 año en el club, en 1 período');
expect(formatSeniority(1, 1)).toBe('1 mes en el club, en 1 período');
expect(formatSeniority(0, 1)).toBe('Menos de 1 mes en el club, en 1 período');
expect(expiryState('2026-12-06', '2026-12-07')).toBe('vencido');
expect(expiryState('2027-01-06', '2026-12-07')).toBe('por_vencer');
expect(expiryState('2027-01-07', '2026-12-07')).toBe('vigente');
expect(expiryState(null, '2026-12-07')).toBe('sin_vencimiento');

// positions.test.ts
expect(cyclePosition({}, 'DC')).toEqual({ DC: 'principal' });
expect(cyclePosition({ DC: 'principal' }, 'DC')).toEqual({ DC: 'secundaria' });
expect(cyclePosition({ DC: 'secundaria' }, 'DC')).toEqual({});
// marcar una nueva principal degrada la anterior a secundaria
expect(cyclePosition({ DC: 'principal' }, 'EI')).toEqual({ DC: 'secundaria', EI: 'principal' });
```

- [ ] **Step 3: Correr y ver que fallan.** `npx vitest run test/shared` → FAIL (módulos no existen).
- [ ] **Step 4: Implementar** las funciones con las firmas de arriba. Fechas como strings ISO comparadas con aritmética de calendario (no `Date` con zona horaria local).
- [ ] **Step 5: Correr y ver que pasan.** `npx vitest run test/shared` → PASS.
- [ ] **Step 6: Commit** `feat: utilidades de RUT, fechas y posiciones`

---

### Task 2: Esquema de base de datos y catálogo (categorías, temporadas, posiciones)

**Files:**
- Create: `migrations/0001_init.sql`, `migrations/0002_seed.sql`, `src/worker/index.ts`, `src/worker/routes/catalog.ts`, `src/shared/schemas.ts`, `src/shared/types.ts`
- Modify: `wrangler.jsonc` (binding `DB` a D1 `club-futbol`, binding `FILES` a R2 `club-futbol-files`, `assets.directory = "dist/web"`, `assets.not_found_handling = "single-page-application"`, `run_worker_first = ["/api/*"]`), `vitest.config.ts` (proyecto `worker` con `@cloudflare/vitest-pool-workers`, aplicando migraciones antes de cada archivo de test)
- Test: `test/worker/catalog.test.ts`

**Esquema (0001_init.sql)** — nombres exactos que usan todas las tareas:

| Tabla | Columnas |
| --- | --- |
| `players` | `id TEXT PK`, `rut TEXT UNIQUE NOT NULL`, `first_names`, `last_names` NOT NULL, `birth_date TEXT NOT NULL`, `nationality`, `phone`, `email`, `address`, `photo_key`, `league_registration_no`, `primary_position`, `secondary_positions TEXT` (JSON array), `dominant_foot` ('derecho'\|'izquierdo'\|'ambos'), `height_cm INTEGER`, `weight_kg REAL`, `health_provider` ('fonasa'\|'isapre'\|'otra'), `health_provider_name`, `blood_type`, `has_insurance INTEGER`, `insurance_company`, `insurance_policy`, `insurance_coverage`, `insurance_valid_until`, `allergies`, `emergency_name`, `emergency_phone`, `emergency_relation`, `status` ('activo'\|'lesionado'\|'prestamo'\|'baja') NOT NULL, `status_changed_at`, `status_note`, `consent_health INTEGER`, `consent_image INTEGER`, `consent_date`, `consent_signed_by`, `created_at`, `updated_at` |
| `guardians` | `id PK`, `player_id FK`, `name NOT NULL`, `rut`, `phone NOT NULL`, `email`, `relation NOT NULL`, `is_primary INTEGER` |
| `club_periods` | `id PK`, `player_id FK`, `joined_on NOT NULL`, `left_on`, `leave_reason` ('fin_contrato'\|'traspaso'\|'retiro'\|'otro') + índice único parcial `(player_id) WHERE left_on IS NULL` |
| `positions` | `code PK`, `name`, `x REAL`, `y REAL` (0–100, % de la cancha, arco rival arriba), `sort INTEGER`, `active INTEGER` |
| `categories` | `id PK`, `name UNIQUE`, `kind` ('adulta'\|'serie'\|'escuela'), `birth_year_from`, `birth_year_to`, `active INTEGER` |
| `seasons` | `id PK`, `name UNIQUE`, `is_current INTEGER` + índice único parcial `(is_current) WHERE is_current = 1` |
| `enrollments` | `id PK`, `player_id`, `category_id`, `season_id`, `shirt_number INTEGER`, `role` ('principal'\|'adicional'), UNIQUE `(player_id, category_id, season_id)` + índice único parcial `(player_id, season_id) WHERE role = 'principal'` |
| `documents` | `id PK`, `player_id`, `doc_type` ('cedula'\|'certificado_medico'\|'autorizacion_apoderado'\|'consentimiento'\|'otro'), `file_key`, `file_name`, `expires_on`, `uploaded_at` |

**Seed (0002_seed.sql):** posiciones `AR` Arquero (50,92), `DFC` Defensa central (50,78), `LI` Lateral izquierdo (20,72), `LD` Lateral derecho (80,72), `VC` Volante de contención (50,64), `VM` Volante mixto (50,50), `VO` Volante ofensivo (50,36), `EI` Extremo izquierdo (20,24), `ED` Extremo derecho (80,24), `DC` Delantero centro (50,14); categoría "Primera adulta" (`adulta`); temporada "2027" actual.

**Interfaces:**
- Produces: rutas `GET/POST /api/categories`, `PUT /api/categories/:id`; `GET/POST /api/seasons`, `POST /api/seasons/:id/current`; `GET/POST /api/positions`, `PUT /api/positions/:code`. `type Env = { DB: D1Database; FILES: R2Bucket; ACCESS_TEAM_DOMAIN: string; ACCESS_AUD: string; DEV_AUTH_BYPASS?: string }` exportado desde `src/worker/index.ts`. `app` (Hono) exportado como default.

- [ ] **Step 1: Tests que fallan** (`catalog.test.ts`, con `DEV_AUTH_BYPASS=1`):
  - `GET /api/positions` → 200 con 10 posiciones ordenadas por `sort`, la primera `AR`.
  - `POST /api/categories {name:'Sub-17', kind:'serie'}` → 201; repetir el mismo nombre → 409.
  - `POST /api/seasons {name:'2028'}` y luego `POST /api/seasons/<id>/current` → `GET /api/seasons` muestra solo `2028` con `is_current: true`.
  - `POST /api/categories {name:'', kind:'serie'}` → 400.
- [ ] **Step 2:** `npx vitest run test/worker/catalog.test.ts` → FAIL.
- [ ] **Step 3: Implementar** migraciones, `index.ts` y `routes/catalog.ts`. Cambiar la temporada actual se hace en un `DB.batch` (apagar todas, encender una). Validación con esquemas zod en `schemas.ts`.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5: Commit** `feat: esquema D1 y catálogo de categorías, temporadas y posiciones`

---

### Task 3: Autenticación con Cloudflare Access

**Files:**
- Create: `src/worker/auth.ts`
- Modify: `src/worker/index.ts` (middleware en `/api/*`)
- Test: `test/worker/auth.test.ts`

**Interfaces:**
- Produces: `accessAuth(): MiddlewareHandler<{ Bindings: Env; Variables: { userEmail: string } }>`. Lee el header `Cf-Access-Jwt-Assertion`, lo valida con `jose.jwtVerify` contra `https://${ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs` (JWKS remoto) con `audience = ACCESS_AUD` e `issuer = https://${ACCESS_TEAM_DOMAIN}`, y guarda `email` en `c.var.userEmail`. Si `DEV_AUTH_BYPASS === '1'`, deja pasar con `userEmail = 'dev@local'`.

- [ ] **Step 1: Tests que fallan:** sin header y sin bypass → 401 en `GET /api/positions`; con un JWT firmado por una clave de prueba (JWKS inyectado con `createLocalJWKSet` mediante una función `getJwks` sobreescribible) y `aud` correcto → 200; `aud` incorrecto → 401; con `DEV_AUTH_BYPASS=1` → 200.
- [ ] **Step 2:** `npx vitest run test/worker/auth.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `auth.ts`; cachear el JWKS remoto a nivel de módulo.
- [ ] **Step 4:** → PASS. Correr también `test/worker/catalog.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: validar identidad de Cloudflare Access en la API`

---

### Task 4: Ficha del jugador: crear, ver y editar

**Files:**
- Create: `src/worker/routes/players.ts`, `src/worker/db/players.ts`
- Modify: `src/shared/schemas.ts` (`playerInputSchema`, `guardianSchema`), `src/shared/types.ts` (`PlayerDetail`)
- Test: `test/worker/players.test.ts`

**Interfaces:**
- Consumes: `normalizeRut`, `isMinor` (Task 1); `Env` (Task 2).
- Produces:
  - `POST /api/players` cuerpo `PlayerInput` (todos los campos de `players` salvo ids/fechas de sistema/estado, más `guardians: GuardianInput[]`, `joinedOn: string`, `primaryPosition?: string`, `secondaryPositions?: string[]`) → 201 `{ id }`. Crea el primer período (`joined_on = joinedOn`) y estado `activo`.
  - `GET /api/players/:id` → `PlayerDetail` = `{ player, guardians, periods, seniority: { months, text }, enrollments: { current, history }, documents, fee }` (enrollments, documents y fee se completan en Tasks 6–8; aquí devuelven `[]`/`{ current: [], history: [] }`/`{ status: 'sin_informacion' }`).
  - `PUT /api/players/:id` cuerpo `PlayerInput` sin `joinedOn` → 200. Reemplaza los apoderados por la lista enviada.
  - `getPlayerDetail(db: D1Database, id: string, today: string): Promise<PlayerDetail | null>` en `db/players.ts`.
  - `todayInChile(): string` en `src/shared/dates.ts`.

- [ ] **Step 1: Tests que fallan:**
  - Crear con RUT `'12.345.678-5'` → 201; `GET` devuelve `player.rut === '12345678-5'`, `status === 'activo'`, un período abierto con `joined_on` igual al enviado.
  - Crear otro con RUT `'123456785'` → 409 `{ error: 'rut_duplicado' }`.
  - RUT `'12.345.678-4'` → 400 `{ error: 'rut_invalido' }`.
  - Nacido `2010-03-01` sin apoderados → 400 `{ error: 'apoderado_requerido' }`; con un apoderado → 201.
  - Nacido `2008-12-07`, `today = 2026-12-07`, sin apoderados → 201 (cumplió 18).
  - `secondaryPositions` que incluye la `primaryPosition` → 400 `{ error: 'posicion_repetida' }`; código de posición inexistente → 400.
  - `DELETE /api/players/:id` → 404/405 (no existe la ruta).
  - `PUT` cambia `phone` y deja un apoderado nuevo → `GET` refleja ambos.
- [ ] **Step 2:** `npx vitest run test/worker/players.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** `today` se obtiene con `todayInChile()` y es inyectable en tests (header `X-Test-Today` aceptado solo cuando `DEV_AUTH_BYPASS === '1'`). Escrituras multi-tabla con `DB.batch`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: crear, ver y editar la ficha del jugador`

---

### Task 5: Estado y períodos en el club

**Files:**
- Modify: `src/worker/routes/players.ts`, `src/worker/db/players.ts`
- Test: `test/worker/status.test.ts`

**Interfaces:**
- Produces: `POST /api/players/:id/status` cuerpo `{ status: 'activo'|'lesionado'|'prestamo'|'baja', date: string, note?: string, leaveReason?: 'fin_contrato'|'traspaso'|'retiro'|'otro' }`.
  - A `baja`: exige `leaveReason`; cierra el período abierto (`left_on = date`).
  - De `baja` a cualquier otro: abre un período nuevo (`joined_on = date`).
  - Entre estados no-baja: solo cambia estado, fecha y nota.

- [ ] **Step 1: Tests que fallan:**
  - Jugador creado con ingreso `2020-01-15`; baja `2022-03-10` motivo `traspaso` → período cerrado; `status === 'baja'`.
  - Baja sin `leaveReason` → 400.
  - Reactivar `2024-05-01` → 2 períodos, uno abierto; con `today=2026-12-07`, `seniority.text === '4 años y 8 meses en el club, en 2 períodos'`.
  - Reactivar dos veces seguidas (activo → activo) no abre otro período (sigue habiendo 2).
  - `lesionado` → `activo` no toca períodos.
- [ ] **Step 2:** `npx vitest run test/worker/status.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: estados del jugador y períodos en el club`

---

### Task 6: Categorías del jugador por temporada (habilitación)

**Files:**
- Create: `src/worker/routes/enrollments.ts`
- Modify: `src/worker/db/players.ts` (completar `enrollments` en `PlayerDetail`)
- Test: `test/worker/enrollments.test.ts`

**Interfaces:**
- Produces: `PUT /api/players/:id/enrollments` cuerpo `{ seasonId: string, items: { categoryId: string, role: 'principal'|'adicional', shirtNumber?: number }[] }` → reemplaza todas las inscripciones del jugador en esa temporada. `PlayerDetail.enrollments.current` = de la temporada actual; `history` = de las demás, agrupadas por temporada, más recientes primero. Cada item incluye `categoryName`, `seasonName`, `role`, `shirtNumber`.

- [ ] **Step 1: Tests que fallan:**
  - Juvenil con `Sub-17` principal y `Primera adulta` adicional → `current` tiene 2, una principal.
  - Dos principales en `items` → 400 `{ error: 'una_principal' }`.
  - Cero principales con al menos un item → 400 `{ error: 'una_principal' }`; `items: []` → 200 (queda sin categorías).
  - Volver a enviar con `Primera adulta` como principal y `Sub-17` adicional → 200 (reemplazo, no choca con el índice único).
  - Inscripción en temporada no actual aparece en `history`, no en `current`.
- [ ] **Step 2:** `npx vitest run test/worker/enrollments.test.ts` → FAIL.
- [ ] **Step 3: Implementar** con `DB.batch([delete…, insert…])`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: categorías del jugador por temporada`

---

### Task 7: Lista del plantel con filtros y estado de cuotas

**Files:**
- Create: `src/worker/fees.ts`
- Modify: `src/worker/routes/players.ts`, `src/worker/db/players.ts`
- Test: `test/worker/roster-list.test.ts`

**Interfaces:**
- Produces:
  - `type FeeStatus = { status: 'al_dia' | 'atrasado' | 'sin_informacion'; amountDue?: number; lastPaymentOn?: string }`
  - `interface FeeStatusProvider { getMany(playerIds: string[]): Promise<Map<string, FeeStatus>> }`; `nullFeeProvider` devuelve `sin_informacion` para todos. `getFeeProvider(env: Env): FeeStatusProvider` (hoy siempre `nullFeeProvider`; el módulo de pagos lo reemplazará).
  - `GET /api/players?q=&categoryId=&seasonId=&status=&fee=&docs=` → `{ items: PlayerListItem[] }` con `PlayerListItem = { id, fullName, rut, age, primaryPosition, status, categories: { name, role }[], fee: FeeStatus, docsAlert: 'vencido'|'por_vencer'|null, photoUrl: string|null }`. `q` busca en nombres, apellidos y RUT (sin puntos ni guion). `seasonId` por defecto = actual. `docs` acepta `alerta`. Orden: apellidos, nombres.

- [ ] **Step 1: Tests que fallan:**
  - `q=perez` encuentra "Juan Pérez" (búsqueda sin tildes ni mayúsculas); `q=12345678` encuentra por RUT.
  - `categoryId=<Sub-17>` devuelve solo inscritos (principal o adicional) en la temporada actual.
  - `status=baja` devuelve solo dados de baja; sin `status`, la lista excluye `baja`.
  - Todos los items traen `fee.status === 'sin_informacion'`; `fee=atrasado` → lista vacía.
- [ ] **Step 2:** `npx vitest run test/worker/roster-list.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Guardar columna auxiliar `search_text` (minúsculas, sin tildes, RUT sin puntos) en `players`, actualizada al crear/editar (agregar en una migración `0003_search.sql`).
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: lista del plantel con filtros y estado de cuotas`

---

### Task 8: Foto y documentos en R2

**Files:**
- Create: `src/worker/routes/files.ts`
- Modify: `src/worker/db/players.ts` (documentos en `PlayerDetail`, `docsAlert` en la lista)
- Test: `test/worker/files.test.ts`

**Interfaces:**
- Produces:
  - `PUT /api/players/:id/photo` (multipart, campo `file`, solo `image/jpeg|png|webp`, máx. 5 MB) → guarda en `photos/<playerId>/<uuid>`; reemplaza `photo_key` y borra la foto anterior de R2.
  - `POST /api/players/:id/documents` (multipart: `file`, `docType`, `expiresOn?`; PDF o imagen, máx. 10 MB) → 201 `{ id }`, clave `documents/<playerId>/<uuid>`.
  - `DELETE /api/documents/:id` → borra fila y objeto.
  - `GET /api/files/*key` → transmite el objeto con su `content-type` (protegido por Access como todo `/api/*`).
  - `PlayerDetail.documents: { id, docType, fileName, expiresOn, expiry: ExpiryState, url }[]`.

- [ ] **Step 1: Tests que fallan:**
  - Subir foto PNG → `GET /api/players/:id` trae `photoUrl` y `GET` de esa URL responde 200 `image/png`.
  - Subir `text/plain` como foto → 415. Archivo de 6 MB → 413.
  - Documento `certificado_medico` con `expiresOn=2026-12-20` y `today=2026-12-07` → `expiry === 'por_vencer'`; en la lista `docsAlert === 'por_vencer'`; `docs=alerta` lo incluye.
  - Borrar el documento → desaparece de la ficha y de R2.
- [ ] **Step 2:** `npx vitest run test/worker/files.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: foto y documentos del jugador`

---

### Task 9: Nómina e importación desde Excel (API)

**Files:**
- Create: `src/worker/routes/rosters.ts`, `src/worker/routes/import.ts`
- Modify: `src/shared/schemas.ts` (`importRowSchema`)
- Test: `test/worker/rosters.test.ts`, `test/worker/import.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/rosters?categoryId=&seasonId=` → `{ category, season, rows: { fullName, rut, birthDate, leagueRegistrationNo, shirtNumber, role }[] }`, excluye `baja`, orden por dorsal y luego apellidos.
  - `POST /api/import?dryRun=1|0` cuerpo `{ rows: ImportRow[] }` con `ImportRow = { rut, firstNames, lastNames, birthDate, joinedOn, phone?, email?, primaryPosition?, guardianName?, guardianPhone?, guardianRelation? }` → `{ ok: boolean, errors: { row: number, field: string, error: string }[], created: number }`. `row` es 1-based según el orden recibido. Con `dryRun=0` y cero errores inserta todo en un `DB.batch`; con algún error no inserta nada.

- [ ] **Step 1: Tests que fallan:**
  - Nómina de `Primera adulta`: un adulto principal dorsal 9 y un juvenil adicional dorsal 17 → 2 filas, en ese orden; el juvenil con `role: 'adicional'`.
  - Import de 3 filas válidas con `dryRun=1` → `ok: true, created: 0` y la base sigue vacía; con `dryRun=0` → `created: 3`.
  - Fila 2 con RUT inválido y fila 3 con el mismo RUT que la fila 1 → `ok: false`, errores `{row:2, field:'rut', error:'rut_invalido'}` y `{row:3, field:'rut', error:'rut_duplicado'}`; la base no cambia.
  - Fila de menor sin `guardianName` → error `apoderado_requerido`.
  - RUT ya existente en la base → `rut_duplicado`.
- [ ] **Step 2:** `npx vitest run test/worker/rosters.test.ts test/worker/import.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Reutilizar la validación de Task 4 (extraer `validatePlayerInput(input, today): ValidationError[]` en `src/shared/schemas.ts` si aún no existe).
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: nómina por categoría e importación de plantel`

---

### Task 10: Frontend base: plantel y vista de ficha

**Files:**
- Create: `vite.config.ts`, `vitest.web.config.ts` (jsdom), `src/web/main.tsx`, `src/web/api.ts`, `src/web/styles.css`, `src/web/pages/Plantel.tsx`, `src/web/pages/Ficha.tsx`, `src/web/components/PitchView.tsx`, `public/manifest.webmanifest`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `index.html`
- Test: `test/web/plantel.test.tsx`, `test/web/ficha.test.tsx`

**Interfaces:**
- Consumes: rutas de Tasks 2–8; tipos de `src/shared/types.ts`.
- Produces: `api` (cliente fetch tipado: `api.players.list(filters)`, `api.players.get(id)`, etc.); rutas de la app `/` (Plantel), `/jugadores/:id` (Ficha), `/jugadores/nuevo`, `/jugadores/:id/editar`, `/catalogo`, `/importar`, `/nomina`. `PitchView({ positions, marks }: { positions: Position[]; marks: PositionMarks })` dibuja la cancha en SVG vertical (arco rival arriba) con cada posición en `(x%, y%)`: principal = círculo relleno, secundaria = solo borde, sin marcar = gris.

- [ ] **Step 1: Tests que fallan** (con `fetch` simulado):
  - Plantel muestra nombre, edad, categorías y una insignia "Docs por vencer" cuando `docsAlert === 'por_vencer'`; escribir en el buscador llama a `api.players.list` con `q`.
  - Ficha muestra la antigüedad en texto exacto `"4 años y 8 meses en el club, en 2 períodos"`, "Cuotas: sin información", la sección Apoderados solo si hay apoderados, y `PitchView` con `DC` relleno.
- [ ] **Step 2:** `npx vitest run -c vitest.web.config.ts` → FAIL.
- [ ] **Step 3: Implementar.** Mobile-first: lista en tarjetas bajo 640 px, tabla sobre 640 px. Manifest con `display: "standalone"`, nombre "Club · Jugadores".
- [ ] **Step 4:** → PASS. `npm run build` termina sin errores.
- [ ] **Step 5: Commit** `feat: pantallas de plantel y ficha`

---

### Task 11: Formulario de jugador con selector de posiciones en cancha

**Files:**
- Create: `src/web/pages/JugadorForm.tsx`, `src/web/components/PitchSelector.tsx`, `src/web/components/GuardiansEditor.tsx`, `src/web/components/EnrollmentsEditor.tsx`, `src/web/components/DocumentsPanel.tsx`
- Test: `test/web/pitch-selector.test.tsx`, `test/web/jugador-form.test.tsx`

**Interfaces:**
- Consumes: `cyclePosition`, `isMinor`, `normalizeRut` (Task 1); `PitchView` (Task 10); `api`.
- Produces: `PitchSelector({ positions, value, onChange }: { positions: Position[]; value: PositionMarks; onChange(v: PositionMarks): void })` — cada posición es un botón accesible (`aria-label` = nombre + estado) de al menos 44×44 px; cada toque llama `onChange(cyclePosition(value, code))`. Leyenda "1 toque: principal · 2 toques: secundaria · 3 toques: se quita".

- [ ] **Step 1: Tests que fallan:**
  - Tocar "Delantero centro" una vez → `onChange({DC:'principal'})`; con `value={DC:'principal'}` tocar "Extremo izquierdo" → `onChange({DC:'secundaria', EI:'principal'})`.
  - Formulario: fecha de nacimiento de menor muestra la sección Apoderados como obligatoria y bloquea Guardar sin apoderado con el mensaje "Agrega al menos un apoderado".
  - RUT inválido muestra "RUT inválido" al salir del campo.
  - Seguro = "No" oculta compañía, póliza, cobertura y vigencia.
  - Editor de categorías: elegir principal desde un `select` y marcar adicionales con casillas; no permite marcar la misma como principal y adicional.
  - Al guardar se llama `POST /api/players` y luego `PUT /api/players/:id/enrollments`.
- [ ] **Step 2:** `npx vitest run -c vitest.web.config.ts test/web/pitch-selector.test.tsx test/web/jugador-form.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.** Formulario en bloques plegables (Identidad, Deportivo, Salud, Consentimiento, Apoderados, Categorías, Documentos). Errores de la API (`rut_duplicado`, etc.) se muestran junto al campo.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: formulario de jugador con posiciones en cancha`

---

### Task 12: Catálogo, importación y nómina (pantallas)

**Files:**
- Create: `src/web/pages/Catalogo.tsx`, `src/web/pages/Importar.tsx`, `src/web/pages/NominaPrint.tsx`, `src/web/lib/xlsx.ts`, `public/plantilla-jugadores.xlsx` (generada con `xlsx` en un script `scripts/make-template.ts`)
- Test: `test/web/xlsx.test.ts`, `test/web/importar.test.tsx`

**Interfaces:**
- Consumes: `/api/categories`, `/api/seasons`, `/api/positions`, `/api/rosters`, `/api/import`.
- Produces:
  - `TEMPLATE_HEADERS = ['RUT','Nombres','Apellidos','Fecha de nacimiento','Fecha de ingreso','Teléfono','Correo','Posición principal','Apoderado','Teléfono apoderado','Parentesco apoderado']`
  - `sheetToImportRows(ws: XLSX.WorkSheet): ImportRow[]` (acepta fechas como número de serie Excel o texto `DD-MM-AAAA` / `AAAA-MM-DD`; posición por nombre o código)
  - `rosterToWorkbook(r: RosterResponse): XLSX.WorkBook` (hoja "Nómina", título con categoría y temporada en A1)

- [ ] **Step 1: Tests que fallan:**
  - `sheetToImportRows` con una fila que trae fecha serial `39423` → `birthDate: '2007-12-07'`; con `'07-12-2007'` → igual; posición `'Delantero centro'` → `'DC'`.
  - `rosterToWorkbook` → A1 `"Nómina Primera adulta · Temporada 2027"`, encabezados en la fila 3: `Dorsal, Nombre, RUT, Fecha de nacimiento, N° inscripción, Tipo`.
  - Pantalla Importar: tras elegir archivo muestra la vista previa con errores por fila (llamada `dryRun=1`) y el botón "Importar N jugadores" queda deshabilitado mientras haya errores.
- [ ] **Step 2:** `npx vitest run -c vitest.web.config.ts test/web/xlsx.test.ts test/web/importar.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.** Nómina: botón "Descargar Excel" (`XLSX.writeFile`) y botón "PDF" que abre `NominaPrint` con hoja de estilos de impresión y llama `window.print()`. Catálogo: crear/editar categorías, abrir temporada nueva y marcar actual, editar nombre de posiciones y activarlas/desactivarlas.
- [ ] **Step 4:** → PASS. Correr toda la suite: `npx vitest run && npx vitest run -c vitest.web.config.ts` → PASS.
- [ ] **Step 5: Commit** `feat: catálogo, importación y nómina`

---

### Task 13: Puesta en marcha en Cloudflare (requiere el visto bueno de Fran)

Este paso crea recursos en la cuenta real de Cloudflare y publica la aplicación. No se ejecuta sin la aprobación explícita de Fran.

**Files:**
- Modify: `wrangler.jsonc` (ids reales de D1), `README.md` (cómo correr local, migrar y desplegar)

- [ ] **Step 1:** `npx wrangler d1 create club-futbol` y `npx wrangler r2 bucket create club-futbol-files`; poner el `database_id` en `wrangler.jsonc`.
- [ ] **Step 2:** `npx wrangler d1 migrations apply club-futbol --remote` → aplica 0001–0003 sin errores.
- [ ] **Step 3:** `npm run build && npx wrangler deploy` → URL `*.workers.dev`.
- [ ] **Step 4:** En Cloudflare Zero Trust, crear aplicación Access *self-hosted* para esa URL, política "Permitir" con el correo del encargado (método: código por correo). Copiar el AUD a `ACCESS_AUD` y el dominio del equipo a `ACCESS_TEAM_DOMAIN` (`wrangler secret put` / `vars`), y volver a desplegar.
- [ ] **Step 5: Verificar:** abrir la URL en una ventana privada → pide correo y código; tras entrar, el plantel carga; `curl` a `/api/positions` sin cookie → 302/401.
- [ ] **Step 6: Commit** `chore: configuración de despliegue`
