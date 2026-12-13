import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { FinanzasConfiguracion, FinanzasJugador, FinanzasJugadores } from '../../src/web/pages/Finanzas';
import { POSITIONS, mockApi, renderAt } from './mock-api';

const item = (id: string, fullName: string, fee: any) => ({
  id, fullName, shortName: fullName, rut: '1-9', age: 30, primaryPosition: null, status: 'activo', categories: [{ name: 'Senior', role: 'principal' }], fee, docsAlert: null, photoUrl: null,
});

it('lista jugadores con su condición de cuotas y filtra deudores', async () => {
  const calls: string[] = [];
  mockApi({
    'GET /api/players': (u: URL) => {
      calls.push(u.search);
      const all = [item('a', 'Ana Rojas', { status: 'al_dia', amountDue: 0 }), item('b', 'Beto Soto', { status: 'atrasado', amountDue: 30000 })];
      return { items: u.searchParams.get('fee') === 'atrasado' ? all.slice(1) : all };
    },
  });
  renderAt('/finanzas/jugadores', '/finanzas/jugadores', <FinanzasJugadores />);
  const list = await screen.findByRole('list', { name: 'Jugadores' });
  expect(within(list).getByRole('link', { name: /Beto Soto/ })).toHaveAttribute('href', '/finanzas/jugadores/b');
  expect(within(list).getByText('Debe $30.000')).toBeInTheDocument();
  expect(within(list).getByText('Al día')).toBeInTheDocument();
  // más deuda primero, luego A–Z
  expect(within(list).getAllByRole('link')[0]).toHaveTextContent('Beto Soto');
  await userEvent.click(screen.getByRole('radio', { name: 'A–Z' }));
  expect(within(screen.getByRole('list', { name: 'Jugadores' })).getAllByRole('link')[0]).toHaveTextContent('Ana Rojas');
  await userEvent.click(screen.getByRole('radio', { name: 'Con deuda' }));
  await waitFor(() => expect(calls.at(-1)).toContain('fee=atrasado'));
  await waitFor(() => expect(within(screen.getByRole('list', { name: 'Jugadores' })).getAllByRole('link')).toHaveLength(1));
});

it('muestra a los dados de baja solo si quedaron debiendo', async () => {
  let search = '';
  mockApi({
    'GET /api/players': (u: URL) => {
      search = u.search;
      return { items: [
        item('a', 'Ana Rojas', { status: 'al_dia', amountDue: 0 }),
        { ...item('b', 'Beto Soto', { status: 'atrasado', amountDue: 15000 }), status: 'baja' },
        { ...item('c', 'Caro Díaz', { status: 'al_dia', amountDue: 0 }), status: 'baja' },
      ] };
    },
  });
  renderAt('/finanzas/jugadores', '/finanzas/jugadores', <FinanzasJugadores />);
  const list = await screen.findByRole('list', { name: 'Jugadores' });
  expect(search).toContain('status=todos');
  expect(within(list).getByText(/Dado de baja/)).toBeInTheDocument();
  expect(within(list).getByRole('link', { name: /Beto Soto/ })).toBeInTheDocument();
  expect(within(list).queryByRole('link', { name: /Caro Díaz/ })).toBeNull();
});

const playerDetail = (over: any = {}) => ({
  player: { id: 'p1', firstNames: 'Ana María', lastNames: 'Rojas', rut: '167458467', age: 30, primaryPosition: 'DC', phone: '+56912345678', ...over },
  enrollments: { current: [{ categoryName: 'Senior', role: 'principal', shirtNumber: 9 }], history: [] },
});
const settings = { startMonth: 3, endMonth: 12, dueDay: 5 };

it('muestra la cabecera común con datos de dinero y los botones de cobro', async () => {
  mockApi({
    'GET /api/players/:id/fees': {
      status: { status: 'atrasado', amountDue: 20000 },
      seasons: [{ seasonId: 's', seasonName: '2026', year: 2026, settings, monthlyAmount: 15000, override: null, months: [
        { month: 10, amount: 15000, paid: 15000, due: 0, state: 'pagado' },
        { month: 11, amount: 15000, paid: 10000, due: 5000, state: 'vencido' },
        { month: 12, amount: 15000, paid: 0, due: 15000, state: 'vencido' },
      ] }],
      payments: [
        { id: 'a', seasonId: 's', seasonName: '2026', paidOn: '2026-10-02', amount: 15000, method: 'transferencia', note: null, months: [10], source: 'manual', allocations: [] },
        { id: 'b', seasonId: 's', seasonName: '2026', paidOn: '2026-11-20', amount: 10000, method: 'transferencia', note: null, months: [11], source: 'manual', allocations: [] },
      ],
    },
    'GET /api/players/:id': playerDetail(),
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/finanzas/jugadores/p1', '/finanzas/jugadores/:id', <FinanzasJugador />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Ana Rojas' })).toBeInTheDocument();
  expect(screen.getByText('Senior #9 · Delantero centro · 30 años')).toBeInTheDocument();
  expect(await screen.findByText('Debe $20.000')).toBeInTheDocument();
  expect(screen.getByText('Cuota $15.000/mes')).toBeInTheDocument();
  expect(screen.getByText('Último pago vie 20/11')).toBeInTheDocument();
  expect(screen.getByText('1 de 3 pagadas')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ver ficha' })).toHaveAttribute('href', '/jugadores/p1');
  expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull();
  const nav = screen.getByRole('navigation', { name: 'Cobrar' });
  expect(within(nav).queryByText('Llamar')).toBeNull();
  const remind = within(nav).getByRole('link', { name: 'Recordar pago por WhatsApp' });
  const text = new URL(remind.getAttribute('href')!).searchParams.get('text');
  expect(remind.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/56912345678\?text=/);
  expect(text).toContain('Hola Ana, te escribimos de CD Águilas.');
  expect(text).toContain('• Noviembre 2026: $5.000 (abonaste $10.000)');
  expect(text).toContain('Total adeudado: $20.000');
  expect(within(nav).getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/56912345678');
  await userEvent.click(within(nav).getByRole('button', { name: 'Pago' }));
  expect(screen.getByLabelText('Monto')).toHaveValue('20.000');
});

it('sin atrasos no ofrece Recordar', async () => {
  mockApi({
    'GET /api/players/:id/fees': { status: { status: 'al_dia', amountDue: 0 }, seasons: [{ seasonId: 's', seasonName: '2026', year: 2026, settings, monthlyAmount: 15000, override: { monthlyAmount: 10000, reason: 'Hermanos' }, months: [{ month: 12, amount: 10000, paid: 0, due: 10000, state: 'pendiente' }] }], payments: [] },
    'GET /api/players/:id': playerDetail(),
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/finanzas/jugadores/p1', '/finanzas/jugadores/:id', <FinanzasJugador />);
  expect(await screen.findByText('Cuota diferenciada $10.000/mes')).toBeInTheDocument();
  expect(document.querySelector('.ficha-facts')!.textContent).toContain('Al día');
  expect(screen.queryByRole('link', { name: 'Recordar pago por WhatsApp' })).toBeNull();
  expect(await screen.findByRole('button', { name: 'Registrar pago' })).toBeInTheDocument();
});

it('la configuración de cuotas vive en Finanzas', async () => {
  mockApi({
    'GET /api/seasons': { items: [{ id: 's', name: '2026', isCurrent: true }] },
    'GET /api/fees/config': { seasonId: 's', settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, rates: [] },
  });
  renderAt('/finanzas/configuracion', '/finanzas/configuracion', <FinanzasConfiguracion />);
  expect(await screen.findByRole('heading', { name: 'Cuotas 2026' })).toBeInTheDocument();
});
