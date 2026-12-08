import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { FinanzasConfiguracion, FinanzasJugador, FinanzasJugadores } from '../../src/web/pages/Finanzas';
import { mockApi, renderAt } from './mock-api';

const item = (id: string, fullName: string, fee: any) => ({
  id, fullName, rut: '1-9', age: 30, primaryPosition: null, status: 'activo', categories: [{ name: 'Senior', role: 'principal' }], fee, docsAlert: null, photoUrl: null,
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
  await userEvent.click(screen.getByLabelText('Solo deudores'));
  await waitFor(() => expect(calls.at(-1)).toContain('fee=atrasado'));
  await waitFor(() => expect(within(screen.getByRole('list', { name: 'Jugadores' })).getAllByRole('link')).toHaveLength(1));
});

it('muestra los pagos de un jugador con sus acciones', async () => {
  mockApi({
    'GET /api/players/:id/fees': { status: { status: 'al_dia', amountDue: 0 }, seasons: [{ seasonId: 's', seasonName: '2026', year: 2026, settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, monthlyAmount: 15000, override: null, months: [{ month: 12, amount: 15000, state: 'pendiente' }] }], payments: [] },
    'GET /api/players/:id': { player: { id: 'p1', firstNames: 'Ana', lastNames: 'Rojas' }, enrollments: { current: [{ categoryName: 'Senior', role: 'principal' }], history: [] } },
  });
  renderAt('/finanzas/jugadores/p1', '/finanzas/jugadores/:id', <FinanzasJugador />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Ana Rojas' })).toBeInTheDocument();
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
