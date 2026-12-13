import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { CajaResumen, GastoDetalle, GastosPendientes, NuevoGasto, OpeningPanel } from '../../src/web/pages/Caja';
import { mockApi, renderAt } from './mock-api';

const summary = (over: any = {}) => ({
  available: 1245000, pending: 740000, overdue: 120000, after: 505000,
  opening: { amount: 1000000, asOf: '2026-11-01' },
  upcoming: [
    { expenseId: 'liga', description: 'Liga 2026', categoryName: 'Liga', kind: 'cuotas', seq: 5, of: 6, dueOn: '2026-11-30', amount: 120000, overdue: true },
    { expenseId: 'redes', description: 'Redes sociales', categoryName: 'Redes sociales', kind: 'mensual', seq: 3, of: null, dueOn: '2026-12-15', amount: 25000, overdue: false },
  ],
  month: '2026-12',
  movements: [
    { kind: 'ingreso', date: '2026-12-05', id: 'i1', description: 'Ferretería El Sol', detail: 'Auspicio', amount: 150000, receiptUrl: null },
    { kind: 'gasto', date: '2026-12-03', id: 'x:1', expenseId: 'x', description: 'Arbitraje', detail: 'Otros', amount: -40000, receiptUrl: null },
    { kind: 'cuotas', date: '2026-12-02', id: null, description: 'Cuotas de jugadores', detail: 'Diciembre · 18 pagos', amount: 255000 },
  ],
  expenses: [{ id: 'liga', description: 'Liga 2026', categoryId: 'liga', categoryName: 'Liga', kind: 'cuotas', amount: 720000, installments: 6, firstDue: '2026-07-30', endedOn: null, paid: 480000, remaining: 240000, paidCount: 4, itemCount: 6, nextDue: '2026-11-30' }],
  ...over,
});

it('muestra disponible, por pagar, movimientos y gastos', async () => {
  mockApi({ 'GET /api/caja/summary': summary() });
  renderAt('/finanzas/caja', '/finanzas/caja', <CajaResumen />);
  expect(await screen.findByText('$1.245.000')).toBeInTheDocument();
  expect(screen.getByText('$740.000')).toBeInTheDocument();
  expect(screen.getByText('$120.000 atrasado')).toBeInTheDocument();
  expect(screen.getByText('$505.000')).toBeInTheDocument();
  const up = screen.getByRole('list', { name: 'Por pagar' });
  expect(within(up).getByRole('link', { name: /Liga 2026 · cuota 5 de 6/ })).toHaveAttribute('href', '/finanzas/caja/gastos/liga');
  expect(within(up).getByText(/Redes sociales · diciembre/)).toBeInTheDocument();
  expect(within(up).getByText('Venció lun 30/11')).toBeInTheDocument();
  const mv = screen.getByRole('list', { name: 'Movimientos' });
  expect(within(mv).getByText('+$150.000')).toBeInTheDocument();
  expect(within(mv).getByText('−$40.000')).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'Gastos' })).getByText('falta $240.000')).toBeInTheDocument();
  expect(screen.queryByText(/Falta el saldo inicial/)).toBeNull();
});

it('avisa si falta el saldo inicial y cambia de mes', async () => {
  const months: string[] = [];
  mockApi({ 'GET /api/caja/summary': (u: URL) => { months.push(u.searchParams.get('month') ?? ''); return summary({ opening: null }); } });
  renderAt('/finanzas/caja', '/finanzas/caja', <CajaResumen />);
  expect(await screen.findByText(/Falta el saldo inicial/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
  await waitFor(() => expect(months.length).toBe(2));
  expect(months[1] < months[0]).toBe(true);
});

it('crea un gasto en cuotas con vista previa de fechas', async () => {
  let sent: any = null;
  mockApi({
    'GET /api/caja/categories': { items: [{ id: 'liga', name: 'Liga', sort: 1, active: true }] },
    'POST /api/caja/expenses': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return { __status: 201, id: 'g1' }; },
  });
  renderAt('/finanzas/caja/gastos/nuevo', '/finanzas/caja/gastos/nuevo', <NuevoGasto />);
  await userEvent.type(screen.getByLabelText('Descripción'), 'Inscripción liga 2026');
  await screen.findByRole('option', { name: 'Liga' });
  await userEvent.selectOptions(screen.getByLabelText('Categoría'), 'liga');
  await userEvent.click(screen.getByRole('radio', { name: 'En cuotas' }));
  await userEvent.type(screen.getByLabelText('Monto total'), '720000');
  expect(screen.getByLabelText('Monto total')).toHaveValue('720.000');
  const date = screen.getByLabelText('Primera cuota vence');
  await userEvent.clear(date);
  await userEvent.type(date, '2026-07-30');
  expect(screen.getByText(/6 cuotas de \$120\.000: 30\/07, 30\/08, 30\/09, 30\/10, 30\/11, 30\/12/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }));
  await waitFor(() => expect(sent).not.toBeNull());
  expect(sent).toEqual({ description: 'Inscripción liga 2026', categoryId: 'liga', kind: 'cuotas', amount: 720000, installments: 6, firstDue: '2026-07-30', paidOn: null, paidCount: 0, note: null });
  expect(await screen.findByText('otra página')).toBeInTheDocument();
});

it('junta los meses atrasados de un mismo gasto en una fila', async () => {
  const m = (seq: number, dueOn: string, overdue: boolean) => ({ expenseId: 'arb', description: 'Arbitrajes', categoryName: 'Liga', kind: 'mensual', seq, of: null, dueOn, amount: 40000, overdue });
  mockApi({ 'GET /api/caja/summary': summary({ upcoming: [m(1, '2026-09-30', true), m(2, '2026-10-30', true), m(3, '2026-11-30', true), m(4, '2026-12-30', false)] }) });
  renderAt('/finanzas/caja', '/finanzas/caja', <CajaResumen />);
  const list = await screen.findByRole('list', { name: 'Por pagar' });
  expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  expect(within(list).getByText(/Arbitrajes · 3 meses atrasados/)).toBeInTheDocument();
  expect(within(list).getByText('$120.000')).toBeInTheDocument();
  expect(within(list).getByText(/Septiembre a noviembre/)).toBeInTheDocument();
});

it('gasto mensual que empezó antes: elige hasta qué mes ya se pagó', async () => {
  let sent: any = null;
  mockApi({
    'GET /api/caja/categories': { items: [{ id: 'liga', name: 'Liga', sort: 1, active: true }] },
    'POST /api/caja/expenses': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return { __status: 201, id: 'g1' }; },
  });
  renderAt('/finanzas/caja/gastos/nuevo', '/finanzas/caja/gastos/nuevo', <NuevoGasto />);
  await userEvent.type(screen.getByLabelText('Descripción'), 'Arbitrajes');
  await screen.findByRole('option', { name: 'Liga' });
  await userEvent.selectOptions(screen.getByLabelText('Categoría'), 'liga');
  await userEvent.click(screen.getByRole('radio', { name: 'Mensual' }));
  await userEvent.type(screen.getByLabelText('Monto mensual'), '40000');
  const date = screen.getByLabelText('Primer mes vence');
  await userEvent.clear(date);
  await userEvent.type(date, '2026-03-30');
  await userEvent.click(screen.getByLabelText('Ya pagué meses anteriores'));
  await userEvent.selectOptions(screen.getByLabelText('Pagado hasta'), 'Mayo 2026');
  expect(screen.getByText(/Se marcan como pagados Marzo 2026 a Mayo 2026 \(3 meses, \$120\.000\)/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }));
  await waitFor(() => expect(sent).not.toBeNull());
  expect(sent).toMatchObject({ kind: 'mensual', amount: 40000, firstDue: '2026-03-30', paidCount: 3 });
});

const expense = (over: any = {}) => ({
  id: 'liga', description: 'Liga 2026', categoryId: 'liga', categoryName: 'Liga', kind: 'cuotas', amount: 360000, installments: 3, firstDue: '2026-10-30', endedOn: null, note: null, docUrl: null, docName: null,
  items: [
    { seq: 1, dueOn: '2026-10-30', amount: 120000, paidOn: '2026-10-28', receiptUrl: null, overdue: false },
    { seq: 2, dueOn: '2026-11-30', amount: 120000, paidOn: null, receiptUrl: null, overdue: true },
    { seq: 3, dueOn: '2026-12-30', amount: 120000, paidOn: null, receiptUrl: null, overdue: false },
  ],
  paid: 120000, remaining: 240000, ...over,
});

it('paga la siguiente cuota de un gasto', async () => {
  let paid: any = null;
  mockApi({
    'GET /api/caja/expenses/:id': expense(),
    'POST /api/caja/expenses/:id/payments/:seq': (u: URL, init: RequestInit) => { paid = { path: u.pathname, body: JSON.parse(String(init.body)) }; return { __status: 201, ...expense({ paid: 240000, remaining: 120000, items: expense().items.map((i: any) => (i.seq === 2 ? { ...i, paidOn: '2026-12-08', overdue: false } : i)) }) }; },
  });
  renderAt('/finanzas/caja/gastos/liga', '/finanzas/caja/gastos/:id', <GastoDetalle />);
  expect(await screen.findByText(/falta/)).toBeInTheDocument();
  const items = within(screen.getByRole('group', { name: 'Cuotas' })).getAllByRole('button');
  expect(items[0]).toHaveClass('paid');
  expect(items[1]).toHaveClass('late');
  await userEvent.click(screen.getByRole('button', { name: 'Pagar cuota 2 · $120.000' }));
  await waitFor(() => expect(paid).not.toBeNull());
  expect(paid.path).toBe('/api/caja/expenses/liga/payments/2');
  expect(paid.body.paidOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(await screen.findByRole('button', { name: 'Pagar cuota 3 · $120.000' })).toBeInTheDocument();
});

it('guarda el saldo inicial', async () => {
  let sent: any = null;
  mockApi({
    'GET /api/caja/opening': { opening: null },
    'PUT /api/caja/opening': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return { opening: sent }; },
  });
  renderAt('/finanzas/configuracion', '/finanzas/configuracion', <OpeningPanel />);
  await userEvent.type(await screen.findByLabelText('Saldo inicial'), '1000000');
  const d = screen.getByLabelText('Fecha del saldo inicial');
  await userEvent.clear(d);
  await userEvent.type(d, '2026-11-01');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar saldo' }));
  await waitFor(() => expect(sent).toEqual({ amount: 1000000, asOf: '2026-11-01' }));
});

it('gastos por pagar: lista exacta con Pagar en cada fila', async () => {
  const paid: string[] = [];
  const m = (seq: number, dueOn: string) => ({ expenseId: 'arb', description: 'Arbitrajes', categoryName: 'Liga', kind: 'mensual', seq, of: null, dueOn, amount: 40000, overdue: true });
  mockApi({
    'GET /api/caja/summary': summary({ upcoming: [m(3, '2026-03-30'), m(4, '2026-04-30'), { ...m(12, '2027-01-30'), overdue: false }] }),
    'POST /api/caja/expenses/:id/payments/:seq': (u: URL) => { paid.push(u.pathname); return { id: 'arb', items: [] }; },
  });
  renderAt('/finanzas/caja/pendientes', '/finanzas/caja/pendientes', <GastosPendientes />);
  expect(await screen.findByRole('heading', { name: '2 gastos atrasados' })).toBeInTheDocument();
  expect(screen.getByText('Suman $80.000')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Pagar Arbitrajes · marzo' }));
  await waitFor(() => expect(paid).toEqual(['/api/caja/expenses/arb/payments/3']));
});
