# Usuarios y accesos — diseño

Fecha: 2026-12-10 · Pedido por Fran · Maquetas: `capturas/usuarios/` (carpeta del proyecto)

## Por qué

Hoy la app no tiene login (`OPEN_ACCESS=1`): cualquiera con el enlace ve todo, incluidas cuotas y datos de salud. Fran quiere que cada persona del club entre con su propio acceso y vea solo lo suyo: el DT su vista del entrenador (nunca cuotas), el contador Finanzas, y cada jugador las estadísticas del club y su propio perfil. Tiene que ser **gratis** (sin costo por usuario).

## Objetivos

- Entrada propia de la app con **RUT + clave de 4 números**, gratis y sin límite de usuarios.
- Siete perfiles con permisos fijos, más una lista de categorías por usuario.
- Permisos aplicados **en el servidor** (no solo esconder menús).
- Fran crea y administra usuarios en Administración › Usuarios.

## No objetivos

- Pago en línea, correo electrónico, Cloudflare Access (descartado: cobra sobre 50 usuarios).
- Que el jugador confirme asistencia o edite sus datos desde la app (después, si Fran lo pide).
- Permisos a medida por persona (cada uno es perfil + categorías).

## Anti-objetivos

- Que el DT, el PF o un jugador puedan ver cuotas o datos de otros jugadores llamando a la API directo.
- Que Fran quede afuera de su propia app.

## Enfoques considerados

1. **Cloudflare Access (correo + código):** ya integrado en el código, pero gratis solo hasta 50 personas; con jugadores se pasa. Descartado por Fran ("la idea es que sea gratis").
2. **Login propio con correo + código por mail:** sin límite, pero la app tendría que enviar correos (proveedor externo). Más piezas.
3. **Login propio con RUT + clave (elegido por Fran):** primer ingreso con un código de 6 números que Fran envía por WhatsApp (link `wa.me` con el mensaje escrito, él aprieta Enviar, igual que "Recordar"); ahí la persona crea su clave de 4 números y la usa siempre.

## Perfiles (decididos por Fran)

| Perfil | Administración | Finanzas | Deportivo | Categorías |
|---|---|---|---|---|
| Super usuario (Fran) | Ve y edita, + Usuarios | Ve y edita | Ve y edita, + Configuración de liga | Todas |
| Secretario | Ve y edita (plantel, fichas, nómina, importar, categorías) | Solo resumen de cuotas en la ficha, sin pagos | Partidos, convocatoria, mensaje, planilla: ve y edita | Todas |
| Directorio | Solo ve | Solo ve | Solo ve | Todas |
| Contador | — | Ve y edita (cuotas, jugadores, caja, ajustes). De los jugadores ve nombre, RUT, categoría y **teléfono**; sin salud ni ficha completa | — | Todas |
| DT | — | Nunca ve cuotas | Solo vista del entrenador; **planifica** partidos; sin contacto de jugadores | Las suyas |
| Preparador físico | — | Nunca | Igual que el DT pero **solo mira** (sin Planificar) | Las suyas |
| Jugador | — | Solo **sus** cuotas | Menú propio: **Club** (próximo partido, liga, goleadores, últimos resultados de su categoría principal) y **Mi perfil** (sus stats, sus cuotas, sus datos, solo lectura) | La suya |

Mi llamada (Fran puede corregir): el secretario ve Deportivo › Partidos y Entrenador, pero no Configuración de la liga. El directorio no entra a Usuarios.

## Ingreso

- Pantalla de ingreso (maqueta `6-ingresar.png`): RUT, clave de 4 números, "Recordarme en este teléfono".
- Primer ingreso: RUT + código de 6 números → pantalla "Crea tu clave" (`7-crear-clave.png`), repetirla, entra.
- Código de invitación: 6 números al azar, un solo uso, vence en 7 días. Reenviar = nuevo código, el anterior deja de servir. Olvidó su clave = Fran/secretario le envía un código nuevo (la clave anterior se borra).
- Claves fáciles (1234, 0000, 1111…): **permitidas para jugadores** (Fran: "que sea una clave fácil, la vista es limitada a ellos"). Para perfiles que ven datos de otros (secretario, directorio, contador, cuerpo técnico, super usuario) no se aceptan claves fáciles (todos iguales, escaleras, año).
- Bloqueo: 5 fallos seguidos → ese RUT espera 15 minutos; 10 fallos seguidos → bloqueado hasta que le envíen un código nuevo. Un ingreso correcto reinicia la cuenta.
- Sesión: cookie `HttpOnly; Secure; SameSite=Lax`. Con "Recordarme" dura 90 días; sin, se cierra al cerrar el navegador (máx. 12 h). "Salir" la borra. Desactivar un usuario o enviarle código nuevo cierra sus sesiones.
- La clave y los códigos se guardan con hash (PBKDF2 de WebCrypto + sal), nunca en texto.

## Usuarios (Administración › Usuarios, solo super usuario)

- Lista agrupada por perfil (`1-usuarios.png`): nombre, último ingreso, categorías; desactivados en gris.
- Nuevo/editar usuario (`2-nuevo-usuario.png`): nombre, RUT, teléfono, perfil, categorías (DT/PF eligen; los demás "Todas"), resumen de qué puede hacer. "Guardar y enviar código" abre WhatsApp con el mensaje y el enlace a la app.
- Jugadores: no se crean a mano en Usuarios. Fila "N de M con acceso". Desde la ficha del jugador: "Dar acceso a la app" / "Reenviar código" / "Quitar acceso" (usa RUT y teléfono de la ficha). Opción "Dar acceso a todos" genera los códigos y muestra la lista para ir enviando cada WhatsApp (uno por uno, Fran aprieta Enviar; no hay envío masivo automático).
- Un jugador dado de baja pierde el acceso automáticamente.
- Si una persona es jugador y además staff (ej. un jugador secretario), entra con el perfil de staff; un RUT = un usuario.

## Cómo se aplica

- Reemplaza `accessAuth` por un middleware de sesión: lee la cookie, carga usuario, perfil y categorías en `c.var`. Sin sesión → 401 y la web muestra la pantalla de ingreso.
- Cada ruta de la API declara qué perfil puede leerla o escribirla (tabla de permisos en un solo archivo compartido con la web). Directorio: solo GET. Filtrado por categoría en las consultas para DT, PF y jugador.
- Respuestas recortadas según perfil: DT/PF nunca reciben cuotas ni contacto; contador no recibe salud ni documentos; jugador solo recibe su propio jugador.
- Rutas nuevas para el jugador: `/api/me` (usuario actual), `/api/me/club`, `/api/me/profile`.
- La web arma el menú según el perfil (`3-que-ve-cada-perfil.png`): DT/PF entran directo a Entrenador sin menú de áreas; jugador ve "Club · Mi perfil".
- Se quitan `OPEN_ACCESS`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` y la dependencia de Cloudflare Access. `DEV_AUTH_BYPASS` se mantiene solo para pruebas locales (entra como super usuario).

## Datos (migración 0017)

- `users`: id, name, rut (único), phone, role, player_id (para jugadores), active, pin_hash, invite_hash, invite_expires_at, failed_count, locked_until, last_login_at, created_at.
- `user_categories`: user_id, category_id.
- `sessions`: id (hash del token), user_id, expires_at, created_at.

## Puesta en marcha

1. Fran aprueba el PR; se aplica la migración 0017 en producción (con su OK).
2. Se crea el usuario super usuario de Fran con su RUT y se le entrega su código en este hilo; él crea su clave.
3. Al unir el PR a main, la app pide login a todos. Los datos de prueba siguen ahí hasta que Fran decida borrarlos.

## Queda al constructor

Nombres de tablas y columnas, forma exacta de la tabla de permisos, textos de error, diseño de la lista "Dar acceso a todos" (seguir el estilo de la app: vidrio, granate, botones iguales).
