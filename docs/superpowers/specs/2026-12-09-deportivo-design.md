# Módulo Deportivo — diseño

Fecha: 2026-12-09 · Pedido por Fran · Maquetas: `/mnt/project-files/club-futbol/capturas/deportivo/` (1 a 6)

## Para qué

Hoy Fran arma a mano, antes de cada partido, la lista de quién va (los jugadores confirman por WhatsApp) y se la manda al DT con un formato fijo de emojis. Después del partido se saca una foto de la planilla en cancha. Resultados, tabla, goles y tarjetas los publica la liga en liganorte.cl, pero no quedan en ningún registro del club.

El módulo busca:
1. Que la lista para el DT salga de la app, con el mismo formato, juntando lo que la app ya sabe (lesionados, deudas).
2. Que cada partido quede registrado: planilla (foto), quién jugó, resultado, goles y tarjetas.
3. Saber quién está disponible para el próximo partido (lesiones, suspensiones por tarjetas).
4. Ver la tabla y la posición del equipo, y estadísticas por jugador.

**No es objetivo:** que los jugadores confirmen desde la app (la confirmación sigue por WhatsApp); envío automático de mensajes; leer la planilla con IA (Fran prefiere subirla y marcar a mano); entrenamientos y lesiones detalladas (módulos después).

**Sería un fracaso si:** marcar la lista toma más tiempo que hacerlo en WhatsApp; el mensaje no se parece al que Fran ya manda; o la app muestra datos de la liga equivocados sin que se note.

## Decisiones de Fran

- Confirmación por WhatsApp; Fran marca en la app a cada jugador: ✅ va, ❌ no va, 🔜 por confirmar, ⚒️ trabajo.
- ♿ lesionado sale solo del estado "lesionado" de la ficha.
- 💰 cuotas atrasadas sale solo de Finanzas, desde **1 cuota vencida**. Es un aviso: el jugador igual puede confirmar y jugar.
- **Apodo** nuevo en la ficha; es el nombre que se usa en la lista y el mensaje.
- Bloque de **apoyo** con jugadores de otras categorías (ej. "Apoyo dorados", nota "Por si faltan").
- Mensaje para el DT con el formato de Fran (ver abajo), para copiar o abrir en WhatsApp.
- Después de cada partido se **sube la foto de la planilla** a mano (puede haber más de una).
- En el resumen del partido la asistencia muestra **solo quiénes fueron**; esa lista alimenta la asistencia propia de cada jugador.
- La **asistencia que cuenta** (partidos jugados del jugador) es la de la planilla, no la confirmación. Se marca a mano mirando la foto, partiendo de los que confirmaron ✅.
- El partido jugado se ve como **resumen**: resultado, goles, tarjetas, asistencia y planilla. La edición queda aparte ("Editar planilla").
- Tarjetas (regla de la liga): 3 amarillas = una roja; una roja = 1 o más partidos, lo define la liga.
- Los datos oficiales (fixture, resultados, tabla, goleadores, amarillas, expulsados) se **leen de liganorte.cl**. Si la liga cambia su página, se ajusta la lectura.

## Formas de armarlo (consideradas)

1. **Todo a mano:** Fran crea cada partido y anota resultado, goles y tarjetas. Simple y sin dependencias, pero duplica lo que la liga ya publica.
2. **Leer la planilla con IA:** la foto llena asistencia, goles y tarjetas. Descartado por Fran: la planilla se sube a mano y basta.
3. **Leer liganorte.cl + asistencia a mano (elegida):** la liga trae fixture, resultado, tabla, goles, tarjetas y castigos con fecha de regreso; lo único que no publica es quién jugó, que sale de la planilla. Riesgo: la página no es una API; si cambia, se rompe la lectura. Mitigación: todo lo que viene de la liga también se puede anotar o corregir a mano, y la app avisa cuando la lectura falla.

## Cómo funciona

### Menú
Nueva área **Deportivo** en la cabecera (Administración · Finanzas · Deportivo). Submenú: **Partidos · Tabla**. Con tres áreas el nombre del club queda cortado en celular ("C…"): se debe corregir (p. ej. ocultar el subtítulo de sección o achicar las etiquetas en pantallas angostas), con preview a Fran.

### Partidos (maqueta 1)
- Filtro por categoría. "Próximo" arriba con conteo ✅/❌/🔜/♿; "Jugados" abajo con marcador (3 – 1 G / E / P).
- "＋ Nuevo partido" (maqueta 4): categoría, rival, fecha, hora de presentación, hora de partido, cancha, frase libre. Al guardar entran todos los jugadores **habilitados** en esa categoría para la temporada actual, en 🔜.
- Si la categoría está vinculada a la liga, el próximo partido se crea solo desde el fixture (rival, fecha, hora, cancha). Fran solo agrega hora de presentación y frase.

### Convocatoria (maqueta 2)
- Encabezado con fecha, rival, horas, cancha, frase y conteos.
- Lista: arqueros primero (🥅 si su posición principal es arquero), luego por apodo alfabético. Cada fila: botones ✅ ❌ 🔜 ⚒️ (un toque).
- ♿ lesionado y 🟥 suspendido aparecen bloqueados (sin botones). 💰 aparece como chip junto al nombre y no bloquea.
- Apoyo: "＋ Agregar apoyo" busca jugadores de otras categorías; cada uno con los mismos botones y nota opcional. El título del bloque usa la categoría ("Apoyo dorados"); si hay varias categorías, se agrupan.
- Barra inferior: "Ver mensaje" y "WhatsApp".

### Mensaje para el DT (maqueta 3)
Formato fijo (igual al de Fran):
```
📆Sábado 12/12
🔜Presentación: 8:45 hrs | Partido: 9:30 hrs
🆚 JUDICIALES
🏟️Cancha N° 3
<frase>

1. Manu Barraza 🥅 ✅
...
17. Cheo 🔜 💰

Apoyo dorados:
1. Jaime ✅ (Por si faltan)

Voy partido ✅
No voy ❌
Por confirmar 🔜
Lesionado ♿
Trabajo ⚒️
Cuotas 💰
Suspendido 🟥
```
"Copiar" al portapapeles y "Abrir WhatsApp" (`https://wa.me/?text=...`, sin destinatario; Fran elige el chat). Si falta el apodo se usa primer nombre + inicial del apellido.

### Partido jugado: resumen (maqueta 5)
- Marcador con escudos, resultado (Ganado/Empatado/Perdido), categoría, fecha y cancha.
- Goles (por jugador), tarjetas (amarilla con "2ª amarilla del año" como aviso; roja/suspensión con chip "Suspendido N partidos").
- Asistencia: título "Asistencia · N jugadores" y los nombres de quienes jugaron, nada más (decisión de Fran). Cada uno suma a su propia asistencia, que se ve en su ficha.
- Miniatura de la planilla (toca para verla en grande).
- Botones: "Editar planilla" y "Compartir resumen" (texto para WhatsApp).

### Editar planilla (maqueta 6)
- Subir/sacar foto(s) de la planilla (R2, mismo mecanismo que documentos/fotos; `accept="image/*" capture`).
- Resultado (si no vino de la liga o para corregirlo).
- Asistencia: lista prellenada con los ✅ (incluye apoyo); marcar/desmarcar; "＋ Agregar jugador" para quien jugó sin confirmar.
- Goles y tarjetas por jugador: prellenados desde la liga cuando existan; editables.

### Tabla
- Muestra la(s) tabla(s) de la serie tal como la publica la liga (puede haber varias fases: "Descensos partidos ida", etc.), resaltando al club. Indica "Actualizado <fecha/hora>".

### Lectura de la liga
- Configuración por categoría (en Deportivo o Catálogo): URL de la serie en liganorte.cl (ej. `https://liganorte.cl/homepage/super-sr-a/`) y nombre del equipo en la liga (ej. `AGUILAS SSR`).
- La página es HTML renderizado en el servidor (verificado: datos presentes en el HTML, tablas `jsStandings` y TablePress para goleadores/amarillas/expulsados). El Worker la descarga y la lee (HTMLRewriter o parser liviano).
- Frecuencia: una vez al día (Cron Trigger) + botón "Actualizar" manual. Guardar el resultado en D1 con la hora de lectura.
- Qué se toma: fixture/programación (fecha, hora, rival, cancha C1..C8 → "Cancha N° 1"), resultados de nuestros partidos, tablas de posiciones, goleadores, amarillas y expulsados (castigo en fechas, fecha de tribunal, fecha de regreso, motivo), filtrando nuestro equipo.
- Cruce de nombres: la liga usa "EDUARDO MANZO R". Se busca el jugador por nombre + apellido; si no calza o hay dudas, Fran lo vincula una vez y la app recuerda el nombre de la liga para ese jugador.
- Si la lectura falla o la estructura cambió: aviso visible ("No se pudo leer la liga el <fecha>") y todo sigue funcionando a mano.

### Disponibilidad y suspensiones
- Suspendido si: (a) la liga lo lista en expulsados con regreso posterior al próximo partido, o (b) acumuló 3 amarillas en la temporada (contador vuelve a 0 tras cumplir 1 partido), o (c) Fran anotó una roja con N fechas a mano. La app descuenta fechas con cada partido jugado de la categoría.
- La convocatoria muestra al suspendido bloqueado con 🟥.

### Estadísticas por jugador
- Asistencia propia de cada jugador: partidos jugados de su categoría en la temporada ("14 de 16 partidos", %), calculada solo con la asistencia de planilla.
- En la ficha (cabecera común, variante Deportivo): chips "14 de 16 partidos", goles, amarillas/rojas, "Suspendido" si aplica.

## Orden de construcción sugerido

1. **Fase A:** apodo en ficha, área Deportivo, partidos a mano, convocatoria con estados, mensaje WhatsApp, apoyo, planilla (fotos) y asistencia, resumen del partido con resultado/goles/tarjetas a mano.
2. **Fase B:** lectura de liganorte.cl (fixture, resultados, tabla, goles, tarjetas, castigos), cruce de nombres, suspensiones automáticas, Tabla, estadísticas en ficha.

Cada fase con preview a Fran antes de publicar.

## Queda para quien construye

- Esquema de tablas en D1 (partidos, convocados/estado, apoyo, asistencia, goles, tarjetas, fotos de planilla, datos leídos de la liga, vínculo nombre-liga ↔ jugador, config de serie por categoría).
- Parser concreto de la página de la liga y su prueba con un HTML guardado como fixture.
- Detalles visuales siguiendo el estilo actual (vidrio, granate, botones únicos claros).
