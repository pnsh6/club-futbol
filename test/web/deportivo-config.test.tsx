import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import DeportivoConfig, { runSummary } from '../../src/web/pages/DeportivoConfig';
import Catalogo from '../../src/web/pages/Catalogo';
import { mockApi, renderAt } from './mock-api';

const settings = { name: 'Liga Norte de Fútbol', siteUrl: 'https://liganorte.cl', autoDaily: true, importFixture: true, importResults: true, importStats: true, importSanctions: true, lastRunAt: '2026-12-09T21:06:00Z', lastOk: true };
const cfg = () => ({
  settings,
  categories: [
    { id: 'cat-super-senior', name: 'Súper Senior', leagueUrl: 'https://liganorte.cl/homepage/super-sr-a/', leagueTeam: 'AGUILAS SSR', lastRun: { at: '2026-12-09T21:06:00Z', categoryId: 'cat-super-senior', name: 'Súper Senior', ok: true, teams: 12, created: 0, linked: 2 } },
    { id: 'cat-dorados', name: 'Dorados', leagueUrl: null, leagueTeam: null, lastRun: null },
  ],
  names: [
    { categoryId: 'cat-super-senior', categoryName: 'Súper Senior', leagueName: 'J. P. ORTIZ', playerId: null, auto: false, playerName: null, goals: 0, yellows: 1 },
    { categoryId: 'cat-super-senior', categoryName: 'Súper Senior', leagueName: 'GONZALO NUÑEZ R', playerId: 'p1', auto: true, playerName: 'G. Núñez', goals: 4, yellows: 0 },
  ],
});

it('muestra la liga general sin botón de lectura y el estado de cada serie', async () => {
  mockApi({
    'GET /api/league/settings': () => cfg(),
    'POST /api/league/sync': { items: [{ categoryId: 'cat-super-senior', name: 'Súper Senior', ok: true, teams: 12, created: 1, results: 1 }] },
  });
  renderAt('/configuracion/liga', '/configuracion/liga', <DeportivoConfig />);
  expect(await screen.findByDisplayValue('Liga Norte de Fútbol')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ir a Categorías' })).toHaveAttribute('href', '/configuracion/categorias');
  expect(screen.queryByRole('button', { name: 'Leer la liga ahora' })).toBeNull();
  expect(screen.getByText('Leída')).toBeInTheDocument();
  expect(screen.getByText('Sin página de la liga')).toBeInTheDocument();
  expect(screen.queryByText('AGUILAS SSR')).toBeNull();
});

it('cada categoría tiene su página de la liga, su última lectura y sus jugadores', async () => {
  const fetch = mockApi({
    'GET /api/league/settings': () => cfg(),
    'GET /api/categories': { items: [
      { id: 'cat-super-senior', name: 'Súper Senior', kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, minAge: 35, maxAge: null, exceptionSlots: 0, senioritySlots: 0, seniorityYears: 3, maxPlayers: null, leagueUrl: 'https://liganorte.cl/homepage/super-sr-a/', leagueTeam: 'AGUILAS SSR' },
      { id: 'cat-dorados', name: 'Dorados', kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, minAge: 42, maxAge: null, exceptionSlots: 0, senioritySlots: 0, seniorityYears: 3, maxPlayers: null, leagueUrl: null, leagueTeam: null },
    ] },
    'GET /api/seasons': { items: [{ id: 's27', name: '2027', isCurrent: true }] },
    'GET /api/positions': { items: [] },
    'GET /api/players': { items: [{ id: 'p9', shortName: 'Juan Ortiz' }] },
    'PUT /api/league/names': { ok: true },
    'PUT /api/categories/:id': { ok: true },
    'POST /api/league/sync': { items: [{ categoryId: 'cat-super-senior', name: 'Súper Senior', ok: true, teams: 12 }] },
  });
  renderAt('/configuracion/categorias', '/configuracion/categorias', <Catalogo />);
  const ss = (await screen.findByText('Súper Senior')).closest('details')!;
  await userEvent.click(within(ss).getByText('Súper Senior'));
  expect(await within(ss).findByDisplayValue('AGUILAS SSR')).toBeInTheDocument();
  expect(within(ss).getByText(/12 equipos/)).toBeInTheDocument();
  expect(within(ss).getByText('G. Núñez')).toBeInTheDocument();
  await userEvent.click(within(ss).getByRole('button', { name: 'Leer la liga ahora' }));
  await waitFor(() => expect(fetch.mock.calls.some((c) => String(c[0]).includes('/api/league/sync?categoryId=cat-super-senior'))).toBe(true));
  await userEvent.click(within(ss).getByRole('button', { name: 'Vincular' }));
  await userEvent.selectOptions(await within(ss).findByRole('combobox', { name: 'Jugador para J. P. ORTIZ' }), 'p9');
  await waitFor(() => {
    const put = fetch.mock.calls.find((c) => String(c[0]).includes('/api/league/names'));
    expect(JSON.parse((put![1] as RequestInit).body as string)).toEqual({ categoryId: 'cat-super-senior', leagueName: 'J. P. ORTIZ', playerId: 'p9' });
  });

  const dor = screen.getByText('Dorados').closest('details')!;
  await userEvent.click(within(dor).getByText('Dorados'));
  await userEvent.type(within(dor).getByLabelText(/Página de la serie/), 'https://liganorte.cl/homepage/dorados-a/');
  await userEvent.type(within(dor).getByLabelText('Nombre del equipo en la liga'), 'AGUILAS DOR');
  await userEvent.click(within(dor).getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => {
    const put = fetch.mock.calls.find((c) => String(c[0]).includes('/api/categories/cat-dorados'));
    expect(JSON.parse((put![1] as RequestInit).body as string)).toMatchObject({ seasonId: 's27', leagueUrl: 'https://liganorte.cl/homepage/dorados-a/', leagueTeam: 'AGUILAS DOR' });
  });
});

it('resume la lectura y los errores', () => {
  expect(runSummary({ categoryId: 'x', name: 'X', ok: false, error: 'HTTP 503' })).toBe('No se pudo leer: HTTP 503');
  expect(runSummary({ categoryId: 'x', name: 'X', ok: true })).toBe('Sin cambios');
  expect(runSummary({ categoryId: 'x', name: 'X', ok: true, linked: 2, sanctions: 1 })).toBe('2 partidos vinculados · 1 castigo');
});
