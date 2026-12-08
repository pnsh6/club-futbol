# Módulo de cuotas y pagos — diseño

Fecha: 2026-12-08 · Pedido por Fran (encargado de CD Águilas)

## Para qué

Hoy el club cobra la cuota por transferencia y no hay un registro común de quién pagó qué mes. Fran quiere saber de un vistazo quién está al día y quién atrasado (en la ficha y en el plantel, que ya muestran "Cuotas: sin información"), y anotar cada pago en segundos desde el celular. Más adelante el club quiere cobro en línea; este módulo debe dejar el camino listo para eso.

## Reglas de cobro (dichas por Fran)

- Cada categoría tiene su propio monto mensual.
- Cada jugador puede tener un monto diferenciado (descuento, beca, etc.).
- Se cobra de marzo a diciembre (10 cuotas por temporada). Plazo hasta el día 5 de cada mes.
- Las cuotas deben ser configurables (Fran): mes de inicio, mes de término y día de plazo se configuran por temporada, con marzo, diciembre y 5 como valores iniciales.
- Un jugador que llega a mitad de año paga desde el mes en que llegó hasta diciembre.
- Un jugador que se retira deja de pagar.
- En algunos meses no se cobra a un jugador (por ejemplo, lesionado que no quiere pagar). Fran lo decide mes a mes.
- Pueden pagar un mes, varios meses o el año completo de una vez.
- Hoy pagan por transferencia.

## Objetivos

1. Configurar por temporada el calendario de cuotas (mes de inicio, mes de término, día de plazo) y el monto mensual de cada categoría.
2. Fijar un monto diferenciado por jugador (opcional, con motivo).
3. Registrar un pago: jugador, fecha, medio, monto y qué meses cubre.
4. Marcar un mes de un jugador como "sin cobro", con motivo.
5. Calcular el estado de cuota de cada jugador (al día / atrasado / sin información) con deuda y último pago, y conectarlo al `FeeStatusProvider` existente para que ficha, plantel y filtro de cuotas funcionen sin cambiar su contrato.
6. Ver por mes quién pagó, quién debe y quién está sin cobro, y cuánto se recaudó.

## No objetivos (por ahora)

- Cobro en línea (link de pago, cargo automático). Es la fase 2; queda preparado (ver "Fase 2").
- Comprobantes adjuntos, boletas o recibos.
- Recordatorios automáticos por WhatsApp o correo.
- Otros cobros (inscripción anual, multas, rifas). Solo cuota mensual.
- Contabilidad del club (gastos, balance).

## Anti-objetivos

- Que Fran tenga que crear a mano las 10 cuotas de cada jugador: los meses que corresponden se derivan solos.
- Que un jugador aparezca atrasado por un mes en que no estaba en el club o que fue marcado sin cobro.
- Que cambiar el monto de una categoría altere pagos ya registrados.

## Enfoques considerados

1. **Registro primero, pago en línea después (elegido por Fran).** Se construye ahora el registro manual de pagos y el cálculo de estado; el cobro en línea se enchufa después y crea los mismos registros de pago.
2. Link de pago desde el inicio (Mercado Pago / Flow con aviso automático). Requiere que el club abra antes una cuenta de comercio; comisión por pago.
3. Cargo mensual automático (suscripción con tarjeta o cuenta, Mercado Pago / Flow / Fintoc). Choca con los meses sin cobro decididos mes a mes y con el pago del año completo.

Fran eligió el 1: igual hay que registrar las transferencias actuales y permite usar el módulo de inmediato.

## Modelo

**Meses cobrables de un jugador en una temporada**: los meses entre el mes de inicio y el de término configurados (por defecto marzo a diciembre) del año de la temporada en que el jugador tuvo un período en el club (`club_periods`) que cubre al menos un día del mes, y tiene inscripción (`enrollments`) en esa temporada. Incluye el mes de llegada y el mes de salida. *(Llamada mía: el mes de salida se cobra; si Fran prefiere que no, es cambiar una comparación.)*

**Monto del mes**: monto diferenciado del jugador si existe; si no, el monto de su categoría **principal** en esa temporada. *(Llamada mía, Fran no lo contradijo: con varias categorías se paga la principal, no la suma.)* Si la categoría no tiene monto configurado, el jugador queda "sin información".

**Estado de cada mes**: `pagado` (cubierto por un pago), `sin_cobro` (marcado), `pendiente` (aún dentro de plazo o mes futuro) o `vencido` (pasó el día de plazo de ese mes, por defecto el 5, sin pago ni marca).

**Estado del jugador** (`FeeStatus`):
- `atrasado` si tiene al menos un mes vencido; `amountDue` = suma de los montos de los meses vencidos.
- `al_dia` si no tiene meses vencidos.
- `sin_informacion` si no tiene meses cobrables configurables (sin inscripción en la temporada vigente o categoría sin monto).
- `lastPaymentOn` = fecha del último pago.
- El estado suma todas las temporadas: las deudas de años anteriores se siguen cobrando (Fran). `amountDue` incluye meses vencidos de temporadas pasadas.

**Deuda bloquea la temporada siguiente** (Fran): un jugador con meses vencidos de temporadas anteriores no puede inscribirse en una temporada nueva. Al intentar inscribirlo se muestra la deuda y se bloquea hasta que pague o se marquen esos meses sin cobro.

Un pago cubre meses completos. *(Llamada mía: no hay pagos parciales de un mes; Fran dijo "un mes, varios o el año".)* El monto del pago se guarda tal cual lo ingresa Fran (se prellena con la suma de los meses elegidos) para respetar lo que realmente transfirieron.

### Tablas nuevas (migración 0008)

- `fee_settings(season_id, start_month, end_month, due_day)` — calendario de cuotas por temporada (3, 12, 5 por defecto).

- `fee_rates(category_id, season_id, monthly_amount)` — monto por categoría y temporada. PK (category_id, season_id).
- `player_fee_overrides(player_id, season_id, monthly_amount, reason)` — monto diferenciado. PK (player_id, season_id).
- `payments(id, player_id, season_id, paid_on, amount, method, note, source, external_ref, created_at, created_by)` — `method` ∈ transferencia, efectivo, otro; `source` ∈ manual, en_linea (fase 2).
- `payment_months(payment_id, player_id, season_id, month)` — UNIQUE (player_id, season_id, month): un mes no se puede pagar dos veces.
- `fee_waivers(player_id, season_id, month, reason, created_at)` — mes sin cobro. PK (player_id, season_id, month).

Montos en pesos chilenos enteros. Meses como entero 3–12.

## Pantallas

**Ficha del jugador** — la tarjeta de cuotas existente pasa a mostrar una fila con los meses cobrables de la temporada (Mar–Dic por defecto), y debajo la deuda de temporadas anteriores si existe, con color por estado, y botones "Registrar pago" y, al tocar un mes, "Marcar sin cobro / Quitar". Si tiene monto diferenciado se muestra.

```
Cuotas 2026 · $15.000/mes            Atrasado · debe $30.000
[Mar✓][Abr✓][May✓][Jun✓][Jul✓][Ago–][Sep!][Oct!][Nov·][Dic·]
                                         [ Registrar pago ]
```

**Registrar pago** (hoja/modal desde ficha o desde Cuotas): meses a marcar (preseleccionados los vencidos más antiguos), botón "Todo el año", fecha (hoy), medio (transferencia por defecto), monto prellenado editable, nota.

**Cuotas** (nueva página en el menú): selector de mes (por defecto el actual dentro de Mar–Dic), resumen (recaudado / por cobrar / sin cobro) y lista de jugadores con su estado ese mes, filtrable por categoría y por "solo deudores". Tocar un jugador abre su ficha.

**Catálogo > Cuotas**: calendario de la temporada (mes de inicio, término, día de plazo) y monto mensual por categoría.

**Editar jugador**: campo opcional "Monto diferenciado" + motivo.

Estilo: el mismo "liquid glass" con acento granate; al día en verde, atrasado en rojo, sin cobro en gris. Probado en ancho iPhone.

## Fase 2 (no se construye ahora)

Un endpoint de aviso del proveedor (Mercado Pago o Flow) creará `payments` con `source = 'en_linea'` y `external_ref`, y sus `payment_months`. Nada del cálculo cambia.

## Restricciones

- Cloudflare Worker + D1 + Hono + React/Vite + Vitest, como el resto de la app. `npm install --legacy-peer-deps`.
- Fecha "hoy" en zona America/Santiago (ya existe `c.var.today`).
- La app sigue sin login (OPEN_ACCESS): solo datos ficticios. `created_by` usa el correo de Access cuando exista.
- PRs pequeños; Fran aprueba cada publicación antes de unir a main. Migraciones en producción se aplican al publicar.

## Queda para quien construye

- Cálculo eficiente del estado para el plantel completo (una o pocas consultas, cálculo en memoria).
- Validaciones (no pagar un mes fuera de los cobrables, no marcar sin cobro un mes ya pagado; anular un pago libera sus meses).
- Anular un pago registrado por error (borrado con confirmación).
- Orden de los PRs.
