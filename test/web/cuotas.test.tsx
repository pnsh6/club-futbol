import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import Cuotas from '../../src/web/pages/Cuotas';
import { mockApi, renderAt } from './mock-api';

const settings = { startMonth: 3, endMonth: 12, dueDay: 5 };
const rows = [
  { playerId: 'a', fullName: 'Carlos Aldía', shortName: 'Carlos Aldía', categoryName: 'Senior', state: 'pagado', amount: 15000 },
  { playerId: 'b', fullName: 'Beto Atrasado', shortName: 'Beto Atrasado', categoryName: 'Senior', state: 'vencido', amount: 15000 },
  { playerId: 'c', fullName: 'Luis Lesionado', shortName: 'Luis Lesionado', categoryName: 'Junior', state: 'sin_cobro', amount: 8000 },
];

it('muestra el mes actual, el resumen, filtra y cambia de mes', async () => {
  const calls: string[] = [];
  mockApi({
    'GET /api/seasons': { items: [{ id: 's', name: '2026', isCurrent: true }] },
    'GET /api/categories': { items: [{ id: 'jun', name: 'Junior', active: true }, { id: 'sen', name: 'Senior', active: true }] },
    'GET /api/fees/month': (u: URL) => {
      calls.push(u.search);
      return { seasonId: 's', month: Number(u.searchParams.get('month')), settings, summary: { collected: 15000, inAdvance: 5000, pending: 15000, waived: 1 }, rows };
    },
  });
  renderAt('/cuotas', '/cuotas', <Cuotas today="2026-06-10" />);
  expect(await screen.findByRole('heading', { name: 'Junio 2026' })).toBeInTheDocument();
  await waitFor(() => expect(calls[0]).toBe('?seasonId=s&month=6'));
  expect(await screen.findByText('$15.000', { selector: '.collected' })).toBeInTheDocument();
  expect(screen.getByText(/incluye \$5\.000 pagados por adelantado/)).toBeInTheDocument();
  expect(screen.getByText('1', { selector: '.waived' })).toBeInTheDocument();
  const list = screen.getByRole('list', { name: 'Jugadores' });
  expect(within(list).getAllByRole('link')).toHaveLength(3);
  expect(within(list).getByRole('link', { name: /Beto Atrasado/ })).toHaveAttribute('href', '/finanzas/jugadores/b');
  await userEvent.click(screen.getByLabelText('Con deuda'));
  expect(within(list).getAllByRole('link')).toHaveLength(1);
  await userEvent.click(within(screen.getByRole('tablist', { name: 'Categoría' })).getByRole('tab', { name: 'Junior' }));
  await waitFor(() => expect(calls.at(-1)).toBe('?seasonId=s&month=6&categoryId=jun'));
  await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
  expect(await screen.findByRole('heading', { name: 'Mayo 2026' })).toBeInTheDocument();
});

it('fuera del calendario abre el último mes y no pasa del primero', async () => {
  mockApi({
    'GET /api/seasons': { items: [{ id: 's', name: '2026', isCurrent: true }] },
    'GET /api/categories': { items: [] },
    'GET /api/fees/month': (u: URL) => ({ seasonId: 's', month: Number(u.searchParams.get('month')), settings: { startMonth: 3, endMonth: 4, dueDay: 5 }, summary: { collected: 0, inAdvance: 0, pending: 0, waived: 0 }, rows: [] }),
  });
  renderAt('/cuotas', '/cuotas', <Cuotas today="2026-12-07" />);
  expect(await screen.findByRole('heading', { name: 'Diciembre 2026' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'Abril 2026' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
  expect(await screen.findByRole('heading', { name: 'Marzo 2026' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeDisabled();
  expect(screen.getByText(/No hay jugadores con cuota en este mes/)).toBeInTheDocument();
});
