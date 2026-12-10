# Vista del entrenador v2: partidos, plantel, jugador y planificación

Aprobada por Fran el 2026-12-10 (maquetas en `capturas/entrenador/v2/`).

## Inicio (Deportivo › Entrenador)
- **Carrusel de partidos** de la categoría: jugados ‹ próximo › siguientes. Parte en el próximo. Todas las tarjetas del mismo alto: encabezado, escudos, fecha DD/MM al centro (sin día de semana) con hora y cancha, y pie oscuro.
  - Jugado: goles en un círculo blanco sobre cada escudo (sin etiqueta de resultado); pie "N jugaron · N amarillas · N rojas" + "Ver resumen ›" (abre el resumen que ya existe).
  - Próximo: "Faltan N días" arriba; barra fina de confirmaciones (solo quienes pueden ir) sobre el pie "van · no van · por confirmar" + "Planificar partido ›".
  - Siguientes: igual que el próximo, pero la disponibilidad (barra, conteos, botón) aparece recién desde el lunes de la semana del partido; antes el pie dice desde qué día.
- **Temporada · liga**: lugar en la tabla (de liganorte.cl, grupo donde está el equipo) y rendimiento % de la temporada, barra G/E/P, jugados, ganados, empatados, perdidos, goles a favor, en contra, diferencia y promedio de goles (de los partidos jugados de la app, que la liga ya alimenta).
- **Plantel**: inscritos de la categoría por posición principal (cada jugador una vez), cada posición desplegable con total y disponibles; cada jugador con PJ x/y, goles y condición (Disponible, Lesionado, Suspendido, 🟨🟨). Tocar abre su detalle.

## Jugador (solo fútbol)
Foto, nombre, apodo, número, categoría, edad, posiciones; condición; temporada (partidos x/y, goles, amarillas, rojas, asistencia %, totales de la liga si hay); estado en el próximo partido; últimos partidos (jugó o no, goles, tarjetas, resultado); lesiones y sanciones (rojas, suspensiones por amarillas, castigos de la liga, lesiones registradas desde ahora). Sin cuotas, RUT ni contacto.

## Planificar partido
- Formación: presets (4-4-2, 4-3-3, 3-5-2, 4-2-3-1, 5-3-2), las guardadas y "Personalizada": líneas de atrás hacia adelante con − / +, el arquero fijo en 1, total N de 11. Se puede guardar con su nombre (ej. 1-3-2-1-2-2).
- Cancha: cada línea a su altura, jugadores repartidos a lo ancho. Tocar un puesto abre la lista de candidatos (confirmados primero, luego por confirmar; sin lesionados, suspendidos, no va ni trabajo).
- Aviso de puestos vacíos; banca = confirmados (✅) que no están en la cancha (decisión de Fran, no hay lista aparte); los "por confirmar" sin ubicar se listan aparte; estrategia (texto libre); compartir formación y banca por WhatsApp (sin estrategia). Se guarda solo.

## Reglas
- El DT nunca ve cuotas.
- Quién usa la vista (DT con acceso propio o Fran) queda pendiente; la app hoy no distingue usuarios.

## Decisiones mías
- La lista "quién va" del v1 queda reemplazada por Planificar partido.
- Cambiar de formación conserva a los jugadores en orden; los que sobran vuelven a la banca.
- Historial de lesiones: se empieza a registrar desde esta versión (tabla nueva); antes solo se conoce la lesión actual.
