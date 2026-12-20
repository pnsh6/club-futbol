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

it('elige qué categorías juegan en cada temporada y su serie', async () => {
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
  expect(await screen.findByText(/serie super-sr-a/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: '2028' }));
  expect(await screen.findByText(/no juega en 2028/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Súper Senior'));
  fireEvent.click(screen.getByLabelText('Juega en 2028'));
  fireEvent.change(screen.getByLabelText(/Página de la serie/), { target: { value: 'https://liganorte.cl/homepage/super-sr-b/' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Guardar' })[0]);
  await waitFor(() => expect(puts).toHaveLength(1));
  expect(puts[0]).toMatchObject({ seasonId: 's28', active: true, leagueUrl: 'https://liganorte.cl/homepage/super-sr-b/' });
});
