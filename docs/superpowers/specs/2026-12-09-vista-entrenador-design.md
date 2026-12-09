# Vista del entrenador (Deportivo › Entrenador)

Aprobada por Fran el 2026-12-09 (maqueta `capturas/entrenador/2-vista-entrenador-simple.png`).

## Para qué
Que el DT vea de un vistazo con quién cuenta para el próximo partido, sin que Fran le reenvíe la información a mano.

## Qué muestra
- Pestañas de categoría (las mismas de Partidos).
- Tarjeta del próximo partido, la misma de Partidos pero sin botones (Fran pidió quitar "Armar convocatoria").
- La barra y los conteos solo consideran a quienes pueden ir: van, no van (incluye "trabaja") y por confirmar. Lesionados y suspendidos no cuentan. El cambio aplica también a la tarjeta de Partidos.
- "Para el partido": jugadores disponibles agrupados por la posición principal de la ficha (🥅 Arqueros, 🛡️ Defensas, 🔄 Volantes, ⚽ Delanteros, ❔ Sin posición). Las posiciones son títulos grandes con "N de M" (N = van, M = disponibles del grupo); en amarillo si quedan pocos (arqueros ≤ 1, resto < la mitad). Nombres más chicos con estado (✅ 🔜 ❌ ⚒️) y aviso corto (🟨🟨 = 2 amarillas, "no va", "trabaja").
- "Lesionados y suspendidos": sección aparte.

## Reglas
- El DT nunca ve cuotas: se quitó 💰 de esta vista y también del "Mensaje al DT" (línea y leyenda). Fran sigue viéndolo en su Convocatoria.
- Solo lectura: no cambia estados.

## Fuera de alcance (después)
- Asistencia a entrenamientos ("Pasar lista"): falta entender cómo funcionan hoy.
- Acceso propio para el DT.

## Decisiones mías
- Orden dentro de cada posición: van, por confirmar, trabaja, no va; luego por nombre.
- Posiciones nuevas del catálogo se agrupan por su nombre (arquero, defensa/lateral, volante/medio, delantero/extremo).
