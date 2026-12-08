import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import Plantel from '../../src/web/pages/Plantel';
import { POSITIONS, mockApi, renderAt } from './mock-api';

const items = [
  { id: 'p1', fullName: 'Juan Pérez', shortName: 'Juan Pérez', rut: '12345678-5', age: 28, primaryPosition: 'DC', status: 'activo', categories: [{ name: 'Primera adulta', role: 'principal' }], fee: { status: 'sin_informacion' }, docsAlert: 'por_vencer', photoUrl: null },
];

it('muestra jugadores y busca', async () => {
  const fetch = mockApi({
    'GET /api/players': { items },
    'GET /api/categories': { items: [{ id: 'cat-primera', name: 'Primera adulta', kind: 'adulta', active: true }] },
    'GET /api/seasons': { items: [{ id: 's', name: '2027', isCurrent: true }] },
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/', '/', <Plantel />);
  expect(await screen.findByText('Juan Pérez')).toBeInTheDocument();
  expect(screen.getByText(/28 años/)).toBeInTheDocument();
  expect(screen.getByRole('listitem')).toHaveTextContent('Primera adulta');
  expect(screen.getByText('Docs por vencer')).toBeInTheDocument();
  await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'perez');
  await waitFor(() => {
    const calls = fetch.mock.calls.map((c) => String(c[0]));
    expect(calls.some((u) => u.startsWith('/api/players?') && u.includes('q=perez'))).toBe(true);
  });
});

it('acciones como íconos con nombre accesible', async () => {
  mockApi({ 'GET /api/players': { items: [] }, 'GET /api/categories': { items: [] }, 'GET /api/seasons': { items: [] }, 'GET /api/positions': { items: [] } });
  renderAt('/', '/', <Plantel />);
  expect(await screen.findByRole('link', { name: 'Nuevo jugador' })).toHaveAttribute('href', '/jugadores/nuevo');
  expect(screen.getByRole('link', { name: 'Importar desde Excel' })).toHaveAttribute('href', '/importar');
  expect(screen.getByRole('link', { name: 'Nómina' })).toHaveAttribute('href', '/nomina');
});
