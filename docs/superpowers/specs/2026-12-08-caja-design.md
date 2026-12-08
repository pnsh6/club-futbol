# Caja del club: diseño

Aprobado por Fran el 2026-12-08, con maquetas en `capturas/caja/`.

## Para qué

Además de las cuotas de los jugadores, el club paga otras cosas: la liga, la indumentaria, las redes sociales y otros gastos. Algunos gastos son mensuales, otros son de una sola vez y otros se pagan en cuotas, como la liga. Fran quiere saber dos cosas en todo momento:

- cuánto dinero tiene disponible el club;
- cuánto falta por pagar.

Todo el dinero está en una sola cuenta bancaria. No se maneja efectivo.

## Qué se construye

Se agrega un submenú **Caja** en Finanzas. El submenú queda así: Cuotas · Jugadores · Caja · Ajustes.

### Resumen (`/finanzas/caja`)

- **Disponible hoy** = saldo inicial + cuotas de jugadores cobradas + otros ingresos − gastos pagados.
  - Solo se cuentan los movimientos con fecha igual o posterior a la fecha del saldo inicial.
  - Si no hay saldo inicial, se parte de 0, se cuentan todos los movimientos y se muestra un aviso para ingresarlo en Ajustes.
- **Por pagar**: todas las cuotas de gastos que aún no se pagan. Lo atrasado (vencido antes de hoy) se muestra aparte y en rojo.
- **Queda después de pagar** = disponible − por pagar.
- Botones **+ Gasto** y **+ Ingreso**.
- **Por pagar**: lista ordenada por fecha de vencimiento. Lo atrasado va en rojo.
- **Movimientos** del mes, con flechas para cambiar de mes:
  - las cuotas de jugadores van en una línea por mes ("Cuotas de jugadores · N pagos");
  - los otros ingresos van en verde;
  - los gastos pagados van en rojo.
- **Gastos**: lista de todos los gastos con lo pagado y lo que falta. Cada uno abre su detalle.

### Gastos

Cada gasto tiene descripción, categoría, tipo y nota. También puede llevar un documento adjunto, como un contrato o una boleta. Los tipos son:

- **Una vez**: un monto y una fecha. Al crearlo se puede marcar "Ya está pagado" (marcado por defecto), con la fecha de pago.
- **Mensual**: un monto mensual y una primera fecha. Se repite cada mes, el mismo día, hasta que se termina con "Terminar".
  - Por pagar incluye los meses que vencen hasta el fin del mes actual. Un gasto sin fin no suma meses futuros sin límite.
- **En cuotas**: un monto total, el número de cuotas y la fecha de la primera cuota. Las cuotas se pagan cada 1 mes.
  - El total se reparte en partes iguales, y la última cuota absorbe la diferencia del redondeo.

El calendario de cada gasto se calcula a partir de su definición. Solo se guardan los pagos, uno por cuota (gasto + número de cuota), con la fecha de pago y un comprobante opcional. Un pago se puede anular.

Si el día del mes no existe en un mes (por ejemplo, el 31), se usa el último día de ese mes.

### Categorías de gastos

Las categorías iniciales son Liga, Indumentaria, Redes sociales y Otros. Se pueden agregar y renombrar en Ajustes.

### Otros ingresos

Cada ingreso tiene fecha, monto, tipo (auspicio, rifa, aporte u otro), descripción y un comprobante opcional. Un ingreso se puede borrar.

### Saldo inicial

El saldo inicial es el monto que había en la cuenta al comienzo de una fecha. Se ingresa en Ajustes y es un solo registro, que se puede editar.

## Fuera de alcance

- Conciliación bancaria y lectura de la cartola.
- Presupuestos por categoría.
- Pagos parciales de gastos.
- Avisos de vencimiento de gastos.

## Decisiones que tomé yo (las puede cambiar Fran)

- Los movimientos anteriores a la fecha del saldo inicial no cuentan en el disponible. Así se pueden marcar como pagadas las cuotas antiguas de la liga sin descuadrar la caja.
- Los gastos mensuales cuentan como por pagar solo hasta el fin del mes actual.
- Los gastos en cuotas siempre son mensuales.
