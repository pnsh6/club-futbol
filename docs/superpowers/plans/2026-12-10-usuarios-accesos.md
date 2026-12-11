# Usuarios y accesos — plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Login propio con RUT + clave de 4 números y permisos por perfil y categoría, aplicados en el servidor.

**Architecture:** Tabla de reglas compartida (`src/shared/access.ts`) que dice qué perfil puede usar cada ruta de la API y qué menú ve. Un middleware de sesión (cookie) reemplaza a Cloudflare Access y un guard aplica las reglas; los handlers que entregan datos sensibles recortan la respuesta según el perfil y validan la categoría.

**Tech Stack:** Hono + D1 (Worker), React/Vite, Vitest (+ @cloudflare/vitest-plugin), WebCrypto PBKDF2.

**Spec:** `docs/superpowers/specs/2026-12-10-usuarios-accesos-design.md`

## Global Constraints

- Perfiles (`Role`): `admin` (super usuario), `secretario`, `directorio`, `contador`, `dt`, `pf`, `jugador`.
- Clave: 4 dígitos. Código de invitación: 6 dígitos, un uso, vence en 7 días.
- Claves fáciles permitidas solo a `jugador`.
- Bloqueo: 5 fallos seguidos → 15 min; 10 fallos seguidos → bloqueado hasta nuevo código.
- Cookie `sid`: `HttpOnly; Secure; SameSite=Lax; Path=/`; con recordar 90 días (Max-Age), sin recordar cookie de sesión y expira en BD a las 12 h.
- Hash: PBKDF2-SHA256, 10 000 iteraciones para la clave (límite de CPU del plan gratis de Workers), 1 para el código de invitación, sal de 16 bytes; token de sesión de 32 bytes guardado como SHA-256.
- DT/PF/jugador nunca reciben cuotas (`fee`, `owes`) ni contacto de otros jugadores.
- Textos en español de Chile, estilo de botones único de la app.

## Review Focus

- RUT escrito con o sin puntos/guion/K minúscula → debe encontrar al usuario (normalizar con `src/shared/rut.ts`).
- Usuario desactivado o jugador dado de baja con sesión abierta → la siguiente llamada da 401.
- DT que pide `/api/matches?categoryId=<otra>` o `/api/matches/<id de otra categoría>` → 403.
- Directorio haciendo POST/PUT/DELETE → 403.
- Reenviar código → la clave anterior y las sesiones dejan de servir.

---

### Task 1: Reglas de acceso compartidas
**Files:** Create `src/shared/access.ts`; Test `test/shared/access.test.ts`
**Produces:** `type Role`; `ROLE_LABEL: Record<Role,string>`; `STAFF_ROLES`; `isEasyPin(pin: string): boolean`; `canUse(role: Role, method: string, path: string): boolean` (path sin `/api`); `SCOPED_ROLES = ['dt','pf','jugador']`; `homeFor(role): string`.
- [ ] Tests: `isEasyPin` true para 0000,1111,1234,4321,2580? (no: solo todos iguales, escaleras asc/desc y 19xx/20xx); `canUse('directorio','PUT','/players/x')===false`; `canUse('contador','POST','/players/x/payments')===true`; `canUse('dt','GET','/players')===false`; `canUse('dt','PUT','/matches/x/plan')===true`; `canUse('pf','PUT','/matches/x/plan')===false`; `canUse('jugador','GET','/me/profile')===true`; `canUse('secretario','GET','/players/x/fees')===true`; `canUse('secretario','POST','/players/x/payments')===false`; ruta desconocida → false salvo admin.
- [ ] Implementar como lista de reglas `{ m: 'GET'|'W'|'*', re: RegExp, roles: Role[] }`, `GET` para lectura, `W` para POST/PUT/DELETE; directorio = todos los GET de staff.
- [ ] Pasar tests y commit.

### Task 2: Migración y almacenamiento de usuarios
**Files:** Create `migrations/0017_usuarios.sql`, `src/worker/db/users.ts`, `src/worker/crypto.ts`; Test `test/worker/users-db.test.ts`
**Produces:** tablas `users`, `user_categories`, `sessions`, `login_attempts` no (contadores en `users`). `hashSecret(s)`, `verifySecret(s, stored)`, `randomDigits(n)`, `sha256Hex(s)`; `issueInvite(db, userId): Promise<string>`; `checkLogin(db, rut, secret, now): Promise<{ ok: true; user: UserRow; needsPin: boolean } | { ok: false; error: 'credenciales'|'bloqueado'|'bloqueado_temporal'; until?: string }>`; `setPin(db, userId, pin)`; `createSession(db, userId, remember): Promise<string>`; `sessionUser(db, token, now)`; `dropSessions(db, userId)`.
- [ ] Tests: invite sirve una vez y vence a los 7 días; 5 fallos → `bloqueado_temporal` 15 min; 10 → `bloqueado`; acierto resetea; issueInvite borra pin y sesiones.
- [ ] Implementar, pasar tests, commit.

### Task 3: Sesión, login y /api/me
**Files:** Rewrite `src/worker/auth.ts`; Create `src/worker/routes/auth.ts`; Modify `src/worker/index.ts`, `wrangler.jsonc`, `vitest.config.ts`, `test/worker/helpers.ts`; Test `test/worker/auth.test.ts` (reemplaza el de Access).
**Produces:** `c.var.user: { id; name; role: Role; categoryIds: string[] | null; playerId: string | null }`. Rutas públicas `POST /api/auth/login {rut, secret, remember}` → `{ needsPin }` + cookie; `POST /api/auth/pin {pin}` (requiere sesión de invitación); `POST /api/auth/logout`; `GET /api/me`. `DEV_AUTH_BYPASS=1` → admin, y header `X-Test-Role`/`X-Test-Categories`/`X-Test-Player` para probar perfiles.
- [ ] Tests de login completo (código → crear clave → entrar con clave), clave fácil rechazada a staff y aceptada a jugador, usuario inactivo → 401, sin cookie → 401.
- [ ] Quitar `OPEN_ACCESS`, `ACCESS_*` y `jose` del código; commit.

### Task 4: Guard por perfil, categoría y recorte de respuestas
**Files:** Create `src/worker/guard.ts`; Modify routes `players.ts, matches.ts, coach.ts, league.ts, files.ts`; Test `test/worker/permissions.test.ts`
**Produces:** middleware `guard()`; `allowCategory(c, categoryId)`; `requireMatchScope(c, match)`.
- [ ] Tests (con headers de prueba): directorio no escribe; dt sin `fee/owes` en `/matches/:id`; dt otra categoría 403; contador en `/players/:id` sin salud ni documentos; jugador solo `categoryId` de su categoría principal; archivos `documents/` y `caja/` no para dt/pf/jugador.
- [ ] Implementar, commit.

### Task 5: API de usuarios y acceso de jugadores
**Files:** Create `src/worker/routes/users.ts`; Modify `players.ts` (baja → desactiva usuario jugador); Test `test/worker/users.test.ts`
**Produces:** `GET /users` (staff + resumen jugadores `{withAccess,total}`), `POST /users`, `PUT /users/:id`, `POST /users/:id/code` → `{ code, waText }`; `GET /players/:id/access`, `POST /players/:id/access` (crea o reenvía) → `{ code, waText }`, `DELETE /players/:id/access`; `POST /players/access/bulk` → `{ items: { playerId, name, phone, code, waText }[] }`. Solo admin.
- [ ] Tests, implementar, commit.

### Task 6: Mi perfil del jugador
**Files:** Create `src/worker/routes/me.ts`; Test `test/worker/me.test.ts`
**Produces:** `GET /me/profile` → `{ player (sin salud), enrollments, seniority, documents (solo tipo y vence), fees: FeeStatus + resumen, sports: PlayerSports }`; `GET /me/club` → `{ categoryId, categoryName }`.
- [ ] Tests, implementar, commit.

### Task 7: Web — sesión, ingreso, crear clave y menús por perfil
**Files:** Create `src/web/auth.tsx` (AuthProvider, `useMe()`), `src/web/pages/Ingresar.tsx`; Modify `main.tsx`, `ClubHeader.tsx`, `api.ts`; Tests `test/web/ingresar.test.tsx`, `test/web/club-header.test.tsx`.
- [ ] Ingreso según maquetas 6 y 7; menú por perfil (maqueta 3): DT/PF sin áreas y entran a `/deportivo/entrenador`, PF sin "Planificar"; jugador "Club · Mi perfil"; "Salir".
- [ ] Commit.

### Task 8: Web — Usuarios y acceso desde la ficha
**Files:** Create `src/web/pages/Usuarios.tsx`, `src/web/components/AccessPanel.tsx`; Modify `Ficha.tsx`, `ClubHeader.tsx` (submenú Usuarios solo admin); Test `test/web/usuarios.test.tsx`.
- [ ] Lista y formulario según maquetas 1 y 2; "Guardar y enviar código" abre `wa.me`; ficha: Dar acceso / Reenviar código / Quitar acceso; "Dar acceso a todos" lista con botón WhatsApp por jugador. Commit.

### Task 9: Web — Club y Mi perfil del jugador
**Files:** Create `src/web/pages/jugador/Club.tsx`, `src/web/pages/jugador/MiPerfil.tsx`; Test `test/web/jugador.test.tsx`.
- [ ] Según maquetas 4 y 5, reutilizando la tarjeta de partido y tabla de liga existentes. Commit.

### Task 10: Verificación y PR
- [ ] `npm test`, `npm run test:web`, `npx tsc --noEmit`, `npm run build`; capturas de la app real con seed local en `capturas/usuarios/app-*.png`; README; PR con migración 0017 pendiente del OK de Fran.
