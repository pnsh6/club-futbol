import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import Catalogo from '../../src/web/pages/Catalogo';
import { POSITIONS, mockApi, renderAt } from './mock-api';

it('muestra la regla de cada categoría con los años de la temporada actual', async () => {
  mockApi({
    'GET /api/categories': { items: [{ id: 'sen', name: 'Senior', kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, minAge: 28, maxAge: null, exceptionSlots: 3, senioritySlots: 1, seniorityYears: 3, maxPlayers: 30 }] },
    'GET /api/seasons': { items: [{ id: 's', name: '2026', isCurrent: true }] },
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/catalogo', '/catalogo', <Catalogo />);
  expect(await screen.findByText(/nacidos en 1998 o antes \(28\+\) · 3 cupos para nacidos en 1999 \(1 de 2000 con 3\+ años en el club\) · máx\. 30/)).toBeInTheDocument();
});

it('elige qué categorías juegan en cada temporada', async () => {
  const { fireEvent, waitFor } = await import('@testing-library/react');
  const cat = { id: 'ss', name: 'Súper Senior', kind: 'adulta', birthYearFrom: null, birthYearTo: null, minAge: 35, maxAge: null, exceptionSlots: 0, senioritySlots: 0, seniorityYears: 3, maxPlayers: null };
  const puts: any[] = [];
  mockApi({
    'GET /api/categories': (url: URL) => ({ items: [url.searchParams.get('seasonId') === 's28'
      ? { ...cat, active: false, leagueUrl: null, leagueTeam: null }
      : { ...cat, active: true, leagueUrl: 'https://liganorte.cl/homepage/super-sr-a/', leagueTeam: 'AGUILAS SSR' }] }),
    'GET /api/seasons': { items: [{ id: 's28', name: '2028', isCurrent: false }, { id: 's27', name: '2027', isCurrent: true }] },
    'GET /api/positions': { items: POSITIONS },
    'PUT /api/categories/:id': (_u: URL, init: RequestInit) => { puts.push(JSON.parse(String(init.body))); return { ok: true }; },
  });
  renderAt('/catalogo', '/catalogo', <Catalogo />);
  expect(await screen.findByText('Súper Senior')).toBeInTheDocument();
  expect(screen.queryByText(/No juega/)).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: '2028' }));
  expect(await screen.findByText(/No juega en 2028/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Súper Senior'));
  fireEvent.click(screen.getByLabelText('Juega en 2028'));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(puts).toHaveLength(1));
  expect(puts[0]).toMatchObject({ seasonId: 's28', active: true });
  expect(puts[0]).not.toHaveProperty('leagueUrl');
});

it('avisa si la edad máxima es menor que la mínima y no guarda', async () => {
  const { fireEvent } = await import('@testing-library/react');
  const puts: any[] = [];
  mockApi({
    'GET /api/categories': { items: [{ id: 'ss', name: 'Súper Senior', kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, minAge: 35, maxAge: null, exceptionSlots: 0, senioritySlots: 0, seniorityYears: 3, maxPlayers: null }] },
    'GET /api/seasons': { items: [{ id: 's27', name: '2027', isCurrent: true }] },
    'GET /api/positions': { items: POSITIONS },
    'PUT /api/categories/:id': (_u: URL, init: RequestInit) => { puts.push(init.body); return { ok: true }; },
  });
  renderAt('/catalogo', '/catalogo', <Catalogo />);
  fireEvent.click(await screen.findByText('Súper Senior'));
  fireEvent.change(screen.getByLabelText(/Edad máxima/), { target: { value: '34' } });
  expect(screen.getByText(/no puede ser menor que la mínima/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(puts).toHaveLength(0);
});
