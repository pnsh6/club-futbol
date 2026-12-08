# Cuotas y pagos — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrar cuotas y pagos de los jugadores y calcular su estado (al día / atrasado / sin información) para ficha, plantel y una página nueva de Cuotas.

**Architecture:** Cálculo puro en `src/shared/fees.ts` (meses cobrables, estado por mes, estado del jugador). El worker carga de D1 lo que el cálculo necesita (`src/worker/db/fees.ts`), expone rutas en `src/worker/routes/fees.ts` y reemplaza `nullFeeProvider` por un proveedor real. La web agrega Catálogo > Cuotas, la tarjeta de cuotas de la ficha con registro de pago, y la página `/cuotas`.

**Tech Stack:** Cloudflare Worker + D1, Hono, Zod, React/Vite, Vitest (`@cloudflare/vitest-plugin` para worker, jsdom para web).

**Spec:** `docs/superpowers/specs/2026-12-08-cuotas-pagos-design.md`

## Global Constraints

- `npm install --legacy-peer-deps`. Tests: `npm test` (shared + worker), `npm run test:web`.
- Montos en pesos chilenos enteros (`number`, sin decimales). Mostrar con `toLocaleString('es-CL')` y `$`.
- Meses como entero 3–12 (1–12 válido en datos); nombres cortos `Mar`…`Dic`.
- Calendario por defecto si una temporada no tiene `fee_settings`: inicio 3, término 12, día de plazo 5.
- Un mes está vencido cuando `today > YYYY-MM-DD` del día de plazo de ese mes (el día 5 aún está en plazo; el 6 vence).
- El año de una temporada sale de `seasonYear(season.name)` (`src/shared/eligibility.ts`). Ojo: la temporada vigente en datos es id `season-2027` con nombre `2026`.
- Monto del mes = monto diferenciado del jugador en esa temporada si existe; si no, el de su categoría **principal** en esa temporada.
- Deuda de temporadas anteriores se sigue cobrando; un jugador con meses vencidos de temporadas de año menor no puede recibir su primera inscripción en una temporada nueva (409 `deuda_pendiente`).
- Textos de UI en español de Chile. Estilo liquid glass existente; al día verde, atrasado rojo (`danger`), sin cobro gris.
- Commits con las líneas de atribución de la sesión. PRs pequeños; Fran aprueba antes de unir a main.

## Review Focus

1. Jugador que llega a mitad de mes (ej. 20 de mayo): mayo es cobrable. → test en Task 1.
2. Hoy es exactamente el día de plazo: el mes no está vencido; al día siguiente sí. → test en Task 1.
3. Jugador que se fue y volvió el mismo año: solo los meses dentro de algún período son cobrables. → test en Task 1.
4. Doble toque en "Registrar pago" para el mismo mes: el segundo responde 409 `mes_ya_pagado` y no duplica. → test en Task 3.
5. Cambiar el monto de una categoría después de pagar no cambia el monto de pagos ya registrados. → test en Task 3.

---

### Task 1: Cálculo puro de cuotas

**Files:**
- Create: `src/shared/fees.ts`
- Test: `test/shared/fees.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type FeeSettings = { startMonth: number; endMonth: number; dueDay: number };
  export const DEFAULT_FEE_SETTINGS: FeeSettings; // {3,12,5}
  export type MonthState = 'pagado' | 'sin_cobro' | 'pendiente' | 'vencido';
  export type MonthView = { month: number; amount: number; state: MonthState };
  export type SeasonFeeInput = {
    year: number; settings: FeeSettings; monthlyAmount: number | null;
    periods: { joinedOn: string; leftOn: string | null }[];
    paidMonths: number[]; waivedMonths: number[];
  };
  export const MONTH_SHORT: string[]; // index 1..12 → 'Ene'..'Dic' (index 0 = '')
  export function chargeableMonths(year: number, settings: FeeSettings, periods: SeasonFeeInput['periods']): number[];
  export function seasonMonths(input: SeasonFeeInput, today: string): MonthView[] | null; // null si monthlyAmount es null
  export function summarizeFees(seasons: (MonthView[] | null)[], lastPaymentOn: string | null): FeeStatus; // FeeStatus de src/shared/types.ts
  ```

- [ ] **Step 1: Escribir tests que fallan** en `test/shared/fees.test.ts`:
  - `chargeableMonths(2026, DEFAULT, [{joinedOn:'2024-03-01', leftOn:null}])` → `[3..12]`.
  - Llega `2026-05-20` → `[5..12]` (mes de llegada incluido).
  - Se va `2026-07-10` → `[3..7]` (mes de salida incluido).
  - Períodos `2026-03-01→2026-04-15` y `2026-09-01→null` → `[3,4,9,10,11,12]`.
  - Período terminado en 2025 → `[]`. Calendario `{4,11,10}` → `[4..11]`.
  - `seasonMonths` con today `2026-06-05`, monto 15000, pagos `[3,4]`, sin cobro `[5]`: mar/abr `pagado`, may `sin_cobro`, jun `pendiente`; today `2026-06-06` → jun `vencido`.
  - `seasonMonths` con `monthlyAmount: null` → `null`.
  - `summarizeFees([meses con jun y jul vencidos a 15000], '2026-05-02')` → `{ status:'atrasado', amountDue:30000, lastPaymentOn:'2026-05-02' }`.
  - Deuda en una temporada anterior + actual al día → `atrasado` con la deuda anterior.
  - Sin vencidos → `{ status:'al_dia', amountDue: 0, lastPaymentOn }`; todas `null` o lista vacía → `{ status:'sin_informacion' }`.
- [ ] **Step 2:** `npx vitest run test/shared/fees.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar en `src/shared/fees.ts`. Un mes es cobrable si algún período cumple `joinedOn <= último día del mes` y (`leftOn` null o `leftOn >= primer día del mes`). Comparar fechas como strings ISO.
- [ ] **Step 4:** `npx vitest run test/shared/fees.test.ts` → PASS.
- [ ] **Step 5:** Commit `feat(cuotas): cálculo de meses y estado de cuotas`.

### Task 2: Tablas y configuración de cuotas

**Files:**
- Create: `migrations/0008_cuotas.sql`, `src/worker/routes/fees.ts`
- Modify: `src/worker/index.ts` (montar `fees`), `src/shared/schemas.ts`, `src/shared/types.ts`
- Test: `test/worker/fees-config.test.ts`

**Interfaces:**
- Consumes: `FeeSettings`, `DEFAULT_FEE_SETTINGS` (Task 1).
- Produces:
  - Tablas: `fee_settings(season_id PK, start_month, end_month, due_day)`; `fee_rates(category_id, season_id, monthly_amount, PK(category_id, season_id))`; `player_fee_overrides(player_id, season_id, monthly_amount, reason, PK(player_id, season_id))`; `payments(id PK, player_id, season_id, paid_on, amount, method CHECK IN ('transferencia','efectivo','otro'), note, source CHECK IN ('manual','en_linea') DEFAULT 'manual', external_ref, created_at, created_by)`; `payment_months(payment_id REFERENCES payments(id) ON DELETE CASCADE, player_id, season_id, month, amount, UNIQUE(player_id, season_id, month))`; `fee_waivers(player_id, season_id, month, reason, created_at, PK(player_id, season_id, month))`. Índices por `player_id`.
  - `GET /api/fees/config?seasonId=` → `FeeConfig = { seasonId; settings: FeeSettings; rates: { categoryId: string; categoryName: string; monthlyAmount: number | null }[] }` (categorías activas, por `sort`).
  - `PUT /api/fees/config` body `FeeConfig` sin nombres → 200 con el `FeeConfig` guardado. `monthlyAmount: null` borra la tarifa.
  - `PUT /api/players/:id/fee-override` `{ seasonId, monthlyAmount, reason }`; `DELETE /api/players/:id/fee-override?seasonId=` → 204.

- [ ] **Step 1: Tests que fallan**: GET de temporada sin configurar devuelve `{3,12,5}` y todas las categorías con `null`; PUT `{startMonth:4,endMonth:11,dueDay:10, rates:[{categoryId:'cat-senior', monthlyAmount:15000}]}` y GET devuelve eso; PUT con `startMonth > endMonth`, `dueDay` 0 o 29, monto negativo o con decimales → 400 `datos_invalidos`; `seasonId` inexistente → 400 `temporada_invalida`; override se guarda y se borra; override para jugador inexistente → 404.
- [ ] **Step 2:** `npx vitest run test/worker/fees-config.test.ts` → FAIL.
- [ ] **Step 3:** Migración + esquemas Zod (`feeConfigSchema`, `feeOverrideSchema`; `dueDay` 1–28, meses 1–12, montos `int().min(0)`) + rutas.
- [ ] **Step 4:** Test → PASS; `npm test` sin regresiones.
- [ ] **Step 5:** Commit `feat(cuotas): tablas y configuración por temporada`.

### Task 3: Pagos, meses sin cobro y estado del jugador

**Files:**
- Create: `src/worker/db/fees.ts`
- Modify: `src/worker/routes/fees.ts`, `src/shared/schemas.ts`, `src/shared/types.ts`
- Test: `test/worker/fees-payments.test.ts`

**Interfaces:**
- Consumes: Task 1 (`seasonMonths`, `summarizeFees`), tablas de Task 2.
- Produces:
  ```ts
  // src/worker/db/fees.ts
  export type PlayerSeasonFees = { seasonId: string; seasonName: string; year: number; monthlyAmount: number | null;
    override: { monthlyAmount: number; reason: string | null } | null; months: MonthView[] | null };
  export async function loadPlayerFees(db: D1Database, playerIds: string[], today: string):
    Promise<Map<string, { seasons: PlayerSeasonFees[]; status: FeeStatus }>>;
  ```
  Considera cada temporada donde el jugador tiene inscripción, en orden de año. Pocas consultas en lote (`IN (...)`), cálculo en memoria.
  - `GET /api/players/:id/fees` → `PlayerFees = { status: FeeStatus; seasons: PlayerSeasonFees[]; payments: PaymentView[] }`, con `PaymentView = { id; seasonId; paidOn; amount; method; note: string | null; months: number[]; source }` (más reciente primero).
  - `POST /api/players/:id/payments` `{ seasonId, months: number[] (≥1, sin repetidos), paidOn, amount, method, note? }` → 201 `{ id }`. Reparte `amount` entre los meses en partes enteras (el resto al primer mes) en `payment_months.amount`. Errores 409: `mes_no_cobrable` (fuera de `chargeableMonths` o sin inscripción), `mes_ya_pagado`, `mes_sin_cobro`.
  - `DELETE /api/payments/:id` → 204 (libera sus meses).
  - `PUT /api/players/:id/waivers` `{ seasonId, month, reason }` → 204; 409 `mes_ya_pagado` si está pagado, `mes_no_cobrable` si no corresponde. `DELETE /api/players/:id/waivers?seasonId=&month=` → 204.

- [ ] **Step 1: Tests que fallan** (temporada `season-2027`, año 2026, tarifa Senior 15000, jugador inscrito principal en `cat-senior`, ingreso `2024-03-01`, today `2026-12-07`):
  - Sin pagos: `status` `atrasado`, `amountDue` 150000 (mar–dic vencidos: diciembre venció el 6 y hoy es 7).
  - Pago de `[3,4,5]` por 45000 → `amountDue` 105000, `lastPaymentOn` = `paidOn`, meses 3–5 `pagado`.
  - Volver a pagar `[5,6]` → 409 `mes_ya_pagado` y no se crea nada (Review Focus 4).
  - Pagar mes 2 → 409 `mes_no_cobrable`.
  - Sin cobro en 6 con motivo `lesión` → mes 6 `sin_cobro`, `amountDue` baja 15000; sin cobro en mes 3 (pagado) → 409 `mes_ya_pagado`; quitar sin cobro lo devuelve a `vencido`.
  - Override 10000 → meses impagos cuentan 10000; los pagos guardados mantienen su monto.
  - Cambiar la tarifa de Senior a 20000 → `payments[0].amount` sigue 45000 (Review Focus 5).
  - Anular el pago → meses 3–5 vuelven a `vencido`.
  - Jugador sin inscripción → `status` `sin_informacion`, `seasons` vacío.
- [ ] **Step 2:** `npx vitest run test/worker/fees-payments.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `loadPlayerFees` y rutas. Insertar pago + meses en un `db.batch`; la violación UNIQUE (`isUniqueViolation`) responde 409 `mes_ya_pagado`.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit `feat(cuotas): registrar pagos y meses sin cobro`.

### Task 4: Conectar el estado a ficha/plantel, bloqueo por deuda y vista por mes

**Files:**
- Modify: `src/worker/fees.ts`, `src/worker/routes/players.ts:32,40`, `src/worker/routes/enrollments.ts` (PUT), `src/worker/routes/fees.ts`
- Test: `test/worker/fees-integration.test.ts`; ajustar `test/worker/roster-list.test.ts` solo si cambia algo esperado (no debería: sin tarifas sigue `sin_informacion`).

**Interfaces:**
- Consumes: `loadPlayerFees` (Task 3).
- Produces:
  - `getFeeProvider(env: Env, today: string): FeeStatusProvider` respaldado por `loadPlayerFees`. Las dos llamadas de `players.ts` pasan `c.var.today`.
  - `PUT /api/players/:id/enrollments`: si el jugador no tiene inscripciones en `seasonId` y tiene meses `vencido` en temporadas de año menor → 409 `{ error: 'deuda_pendiente', amount }`. Editar inscripciones ya existentes no se bloquea.
  - `GET /api/fees/month?seasonId=&month=&categoryId=` → `FeeMonthView = { seasonId; month; summary: { collected: number; pending: number; waived: number }; rows: { playerId; fullName; categoryName: string; state: MonthState; amount: number }[] }`. Filas = jugadores para quienes ese mes es cobrable; `collected` = suma de `payment_months.amount` del mes; `pending` = suma de montos `pendiente` + `vencido`; `waived` = cantidad de sin cobro. Orden por apellido.

- [ ] **Step 1: Tests que fallan**: con tarifa y jugador atrasado, `GET /api/players?fee=atrasado` lo incluye y `GET /api/players/:id` trae `fee.amountDue`; un jugador con mes vencido de 2026 no puede inscribirse en una temporada nueva `2027` (409 `deuda_pendiente`, `amount` correcto) y sí puede tras pagar; `GET /api/fees/month` para mes 3 devuelve resumen y filas con estados correctos, y filtra por categoría.
- [ ] **Step 2:** Test → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Test → PASS; `npm test` completo verde.
- [ ] **Step 5:** Commit `feat(cuotas): estado real en ficha y plantel, bloqueo por deuda`. **Abrir PR 1 (backend)**.

### Task 5: Catálogo > Cuotas y monto diferenciado

**Files:**
- Create: `src/web/components/FeeConfigPanel.tsx`
- Modify: `src/web/pages/Catalogo.tsx`, `src/web/api.ts` (`api.fees.*` y `ERROR_TEXT`)
- Test: `test/web/fee-config.test.tsx`

**Interfaces:**
- Consumes: rutas de Task 2.
- Produces: `api.fees = { config(seasonId), saveConfig(body), setOverride(playerId, body), clearOverride(playerId, seasonId), playerFees(id), pay(id, body), deletePayment(id), waive(id, body), unwaive(id, seasonId, month), month(seasonId, month, categoryId?) }` (todas las rutas de Tasks 2–4). `ERROR_TEXT` agrega: `mes_ya_pagado` "Ese mes ya está pagado", `mes_no_cobrable` "Ese mes no corresponde cobrarlo", `mes_sin_cobro` "Ese mes está marcado sin cobro", `deuda_pendiente` "Tiene cuotas impagas de temporadas anteriores".

- [ ] **Step 1: Test que falla**: el panel muestra mes de inicio/término (selects Mar…Dic), día de plazo y un campo de monto por categoría; al guardar llama `saveConfig` con números enteros (campo vacío → `null`).
- [ ] **Step 2:** `npm run test:web -- fee-config` → FAIL.
- [ ] **Step 3:** Panel como nueva sección "Cuotas" en Catálogo, para la temporada vigente. El monto diferenciado se edita desde la tarjeta de cuotas de la ficha (Task 6), no en el formulario.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit `feat(cuotas): configurar cuotas en el catálogo`.

### Task 6: Tarjeta de cuotas en la ficha y registrar pago

**Files:**
- Create: `src/web/components/FeesCard.tsx`, `src/web/components/PaymentSheet.tsx`
- Modify: `src/web/pages/Ficha.tsx` (reemplaza el chip "Cuotas: …" por `FeesCard` en su sección; el chip de cabecera se mantiene), `src/web/styles.css`, `src/web/pages/JugadorForm.tsx`/`EnrollmentsEditor.tsx` (mostrar `deuda_pendiente` con el monto)
- Test: `test/web/fees-card.test.tsx`

**Interfaces:**
- Consumes: `api.fees.*` (Task 5), `PlayerFees` (Task 3), `MONTH_SHORT` (Task 1).

- [ ] **Step 1: Tests que fallan**:
  - Muestra "Cuotas 2026 · $15.000/mes", 10 casillas Mar–Dic con clase por estado y "Atrasado · debe $…".
  - Con deuda de temporada anterior muestra una línea "Temporada 2025: debe $…".
  - "Registrar pago" abre la hoja con los meses vencidos más antiguos preseleccionados (todos los vencidos), botón "Todo el año" selecciona todos los no pagados ni sin cobro, monto prellenado = suma, medio "Transferencia", fecha hoy; al confirmar llama `pay` y recarga.
  - Tocar un mes vencido ofrece "Marcar sin cobro" (pide motivo); tocar uno sin cobro ofrece "Quitar sin cobro".
  - Lista de pagos con opción "Anular" (confirmación en la UI, no `window.confirm`).
  - Monto diferenciado: "Monto diferenciado" editable con motivo.
- [ ] **Step 2:** `npm run test:web -- fees-card` → FAIL.
- [ ] **Step 3:** Implementar. Casillas en una grilla de 5×2 en ancho iPhone (≤430px), 10×1 en escritorio.
- [ ] **Step 4:** Test → PASS; `npm run test:web` completo verde.
- [ ] **Step 5:** Commit `feat(cuotas): tarjeta de cuotas y registro de pagos en la ficha`.

### Task 7: Página Cuotas por mes

**Files:**
- Create: `src/web/pages/Cuotas.tsx`
- Modify: `src/web/main.tsx` (ruta `/cuotas`), `src/web/components/ClubHeader.tsx` (enlace "Cuotas" en el menú)
- Test: `test/web/cuotas.test.tsx`

**Interfaces:**
- Consumes: `api.fees.month` (Task 5), `FeeMonthView` (Task 4).

- [ ] **Step 1: Tests que fallan**: abre en el mes actual si está dentro del calendario (si no, el último mes del calendario); muestra resumen "Recaudado $… · Por cobrar $… · Sin cobro N"; filtro por categoría y casilla "Solo deudores" (estado `vencido`); cada fila enlaza a `/jugadores/:id`; flechas cambian de mes dentro del calendario.
- [ ] **Step 2:** `npm run test:web -- cuotas` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Test → PASS; `npm test` y `npm run test:web` verdes; `npm run build` sin errores.
- [ ] **Step 5:** Commit `feat(cuotas): página de cuotas por mes`. **Abrir PR 2 (pantallas)** con capturas en ancho iPhone (390px, deviceScaleFactor 2) de Catálogo > Cuotas, ficha con la tarjeta, hoja de pago y página Cuotas, usando datos ficticios en `wrangler dev` local. Guardar capturas en `/mnt/project-files/club-futbol/capturas/cuotas/`.

### Publicación (requiere OK de Fran)

Unir PR 1 y PR 2 a main solo con aprobación de Fran. Workers Builds despliega; la migración 0008 se aplica en la D1 de producción (`96ef6e4e-770e-4689-8301-08f87f739e8d`) al publicar, y se verifica `d1_migrations`.
