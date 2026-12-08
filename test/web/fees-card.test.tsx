import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import FeesCard from '../../src/web/components/FeesCard';
import { mockApi } from './mock-api';

const settings = { startMonth: 3, endMonth: 12, dueDay: 5 };
const months = (states: Record<number, string>, amount = 15000) =>
  Array.from({ length: 10 }, (_, i) => ({ month: i + 3, amount, state: states[i + 3] ?? 'pendiente' }));

const fees = (over: any = {}) => ({
  status: { status: 'atrasado', amountDue: 42000, lastPaymentOn: '2026-03-03' },
  seasons: [
    { seasonId: 's25', seasonName: '2025', year: 2025, settings, monthlyAmount: 12000, override: null, months: months({ 11: 'vencido', 12: 'pagado' }, 12000).map((m) => m.month < 11 ? { ...m, state: 'pagado' } : m) },
    { seasonId: 's26', seasonName: '2026', year: 2026, settings, monthlyAmount: 15000, override: null, months: months({ 3: 'pagado', 4: 'sin_cobro', 5: 'vencido', 6: 'vencido' }) },
  ],
  payments: [{ id: 'pay1', seasonId: 's26', seasonName: '2026', paidOn: '2026-03-03', amount: 15000, method: 'transferencia', note: null, months: [3], source: 'manual' }],
  ...over,
});

it('muestra la temporada actual, la deuda anterior y los meses', async () => {
  mockApi({ 'GET /api/players/:id/fees': fees() });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  expect(await screen.findByText('Cuotas 2026 · $15.000/mes')).toBeInTheDocument();
  expect(screen.getByText('Atrasado · debe $42.000')).toBeInTheDocument();
  expect(screen.getByText('Temporada 2025: debe $12.000')).toBeInTheDocument();
  const grid = screen.getByRole('group', { name: 'Meses 2026' });
  const buttons = within(grid).getAllByRole('button');
  expect(buttons).toHaveLength(10);
  expect(buttons[0]).toHaveClass('pagado');
  expect(buttons[1]).toHaveClass('sin_cobro');
  expect(buttons[2]).toHaveClass('vencido');
  expect(screen.getByText(/03-03-2026 · \$15\.000 · Transferencia · Mar/)).toBeInTheDocument();
});

it('registra un pago con los meses vencidos de la temporada más antigua preseleccionados', async () => {
  let sent: any = null;
  mockApi({
    'GET /api/players/:id/fees': fees(),
    'POST /api/players/:id/payments': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return { __status: 201, id: 'x' }; },
  });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
  expect(screen.getByLabelText('Temporada')).toHaveValue('s25');
  expect(screen.getByLabelText('Monto')).toHaveValue('12000');
  await userEvent.selectOptions(screen.getByLabelText('Temporada'), 's26');
  const sheet = screen.getByRole('group', { name: 'Meses a pagar' });
  expect(within(sheet).getByRole('checkbox', { name: 'May' })).toBeChecked();
  expect(within(sheet).getByRole('checkbox', { name: 'Jun' })).toBeChecked();
  expect(within(sheet).queryByRole('checkbox', { name: 'Mar' })).not.toBeInTheDocument();
  expect(within(sheet).queryByRole('checkbox', { name: 'Abr' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Monto')).toHaveValue('30000');
  await userEvent.click(screen.getByRole('button', { name: 'Todo el año' }));
  expect(screen.getByLabelText('Monto')).toHaveValue('120000');
  expect(screen.getByLabelText('Fecha')).toHaveValue('2026-06-10');
  expect(screen.getByLabelText('Medio')).toHaveValue('transferencia');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar pago' }));
  await waitFor(() => expect(sent).not.toBeNull());
  expect(sent).toEqual({ seasonId: 's26', months: [5, 6, 7, 8, 9, 10, 11, 12], paidOn: '2026-06-10', amount: 120000, method: 'transferencia', note: null });
});

it('marca un mes sin cobro con motivo y lo quita', async () => {
  const calls: string[] = [];
  mockApi({
    'GET /api/players/:id/fees': fees(),
    'PUT /api/players/:id/waivers': (_u: URL, init: RequestInit) => { calls.push(`PUT ${init.body}`); return {}; },
    'DELETE /api/players/:id/waivers': (u: URL) => { calls.push(`DELETE ${u.search}`); return {}; },
  });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  const grid = await screen.findByRole('group', { name: 'Meses 2026' });
  await userEvent.click(within(grid).getAllByRole('button')[2]);
  await userEvent.type(screen.getByLabelText('Motivo'), 'lesión');
  await userEvent.click(screen.getByRole('button', { name: 'Marcar sin cobro' }));
  await waitFor(() => expect(calls[0]).toBe('PUT {"seasonId":"s26","month":5,"reason":"lesión"}'));
  await userEvent.click(within(grid).getAllByRole('button')[1]);
  await userEvent.click(screen.getByRole('button', { name: 'Quitar sin cobro' }));
  await waitFor(() => expect(calls[1]).toBe('DELETE ?seasonId=s26&month=4'));
});

it('anula un pago con confirmación', async () => {
  let deleted = false;
  mockApi({ 'GET /api/players/:id/fees': fees(), 'DELETE /api/payments/:id': () => { deleted = true; return {}; } });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Anular' }));
  expect(deleted).toBe(false);
  await userEvent.click(screen.getByRole('button', { name: 'Sí, anular' }));
  await waitFor(() => expect(deleted).toBe(true));
});

it('guarda un monto diferenciado', async () => {
  let sent: any = null;
  mockApi({ 'GET /api/players/:id/fees': fees(), 'PUT /api/players/:id/fee-override': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return {}; } });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Monto diferenciado' }));
  await userEvent.type(screen.getByLabelText('Monto mensual'), '10000');
  await userEvent.type(screen.getByLabelText('Motivo del monto'), 'hermanos');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar monto' }));
  await waitFor(() => expect(sent).toEqual({ seasonId: 's26', monthlyAmount: 10000, reason: 'hermanos' }));
});

it('sin inscripción ni monto configurado lo explica', async () => {
  mockApi({ 'GET /api/players/:id/fees': { status: { status: 'sin_informacion' }, seasons: [], payments: [] } });
  const { unmount } = render(<FeesCard playerId="p1" today="2026-06-10" />);
  expect(await screen.findByText(/no está inscrito en ninguna temporada/)).toBeInTheDocument();
  unmount();
  mockApi({ 'GET /api/players/:id/fees': fees({ seasons: [{ seasonId: 's26', seasonName: '2026', year: 2026, settings, monthlyAmount: null, override: null, months: null }], payments: [] }) });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  expect(await screen.findByText(/Catálogo/)).toBeInTheDocument();
});

it('explica la deuda al inscribir con el monto', async () => {
  const { ApiFailure, failureText } = await import('../../src/web/api');
  expect(failureText(new ApiFailure(409, 'deuda_pendiente', 'items', { amount: 24000 }))).toMatch(/\$24\.000/);
  expect(failureText(new ApiFailure(409, 'cupo_lleno'))).toBe('La categoría ya tiene el máximo de inscritos');
});

it('sin meses por pagar no ofrece registrar pago', async () => {
  const done = fees({ status: { status: 'al_dia', amountDue: 0 }, seasons: [{ seasonId: 's26', seasonName: '2026', year: 2026, settings, monthlyAmount: 15000, override: null, months: months({ 3: 'pagado', 4: 'pagado', 5: 'pagado', 6: 'pagado', 7: 'pagado', 8: 'pagado', 9: 'pagado', 10: 'pagado', 11: 'sin_cobro', 12: 'pagado' }) }] });
  mockApi({ 'GET /api/players/:id/fees': done });
  render(<FeesCard playerId="p1" today="2026-12-10" />);
  expect(await screen.findByText('Al día')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).not.toBeInTheDocument();
});

it('no guarda un pago con monto vacío o cero', async () => {
  mockApi({ 'GET /api/players/:id/fees': fees() });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
  await userEvent.clear(screen.getByLabelText('Monto'));
  expect(screen.getByRole('button', { name: 'Guardar pago' })).toBeDisabled();
  await userEvent.type(screen.getByLabelText('Monto'), '0');
  expect(screen.getByRole('button', { name: 'Guardar pago' })).toBeDisabled();
});

it('permite marcar sin cobro un mes de una temporada anterior', async () => {
  let sent = '';
  mockApi({ 'GET /api/players/:id/fees': fees(), 'PUT /api/players/:id/waivers': (_u: URL, init: RequestInit) => { sent = String(init.body); return {}; } });
  render(<FeesCard playerId="p1" today="2026-06-10" />);
  const grid = await screen.findByRole('group', { name: 'Meses 2025' });
  await userEvent.click(within(grid).getByRole('button', { name: 'Nov: Vencido' }));
  await userEvent.type(screen.getByLabelText('Motivo'), 'acuerdo');
  await userEvent.click(screen.getByRole('button', { name: 'Marcar sin cobro' }));
  await waitFor(() => expect(sent).toBe('{"seasonId":"s25","month":11,"reason":"acuerdo"}'));
});
