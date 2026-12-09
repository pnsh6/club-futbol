import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import DeportivoConfig, { runSummary } from '../../src/web/pages/DeportivoConfig';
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

it('muestra la liga, las series y los nombres; lee la liga y vincula un nombre', async () => {
  const fetch = mockApi({
    'GET /api/league/settings': () => cfg(),
    'POST /api/league/sync': { items: [{ categoryId: 'cat-super-senior', name: 'Súper Senior', ok: true, teams: 12, created: 1, results: 1 }] },
    'GET /api/players': { items: [{ id: 'p9', shortName: 'Juan Ortiz' }] },
    'PUT /api/league/names': { ok: true },
    'PUT /api/league/series/:id': { ok: true },
  });
  renderAt('/deportivo/configuracion', '/deportivo/configuracion', <DeportivoConfig />);
  expect(await screen.findByDisplayValue('Liga Norte de Fútbol')).toBeInTheDocument();
  expect(screen.getByText(/sin problemas/)).toBeInTheDocument();
  expect(screen.getByText('AGUILAS SSR')).toBeInTheDocument();
  expect(screen.getByText('Sin configurar')).toBeInTheDocument();
  expect(screen.getByText('G. Núñez')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Leer la liga ahora' }));
  expect(await screen.findByText(/12 equipos · 1 partido nuevo · 1 resultado/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Vincular' }));
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Jugador para J. P. ORTIZ' }), 'p9');
  await waitFor(() => {
    const put = fetch.mock.calls.find((c) => String(c[0]).includes('/api/league/names'));
    expect(JSON.parse((put![1] as RequestInit).body as string)).toEqual({ categoryId: 'cat-super-senior', leagueName: 'J. P. ORTIZ', playerId: 'p9' });
  });

  const dorados = screen.getByText('Dorados').closest('li')!;
  await userEvent.click(within(dorados).getByRole('button', { name: 'Agregar página de la liga' }));
  await userEvent.type(within(dorados).getByLabelText('Página de la serie en liganorte.cl'), 'https://liganorte.cl/homepage/dorados-a/');
  await userEvent.type(within(dorados).getByLabelText('Nombre del equipo en la liga'), 'AGUILAS DOR');
  await userEvent.click(within(dorados).getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(fetch.mock.calls.some((c) => String(c[0]).includes('/api/league/series/cat-dorados'))).toBe(true));
});

it('resume la lectura y los errores', () => {
  expect(runSummary({ categoryId: 'x', name: 'X', ok: false, error: 'HTTP 503' })).toBe('No se pudo leer: HTTP 503');
  expect(runSummary({ categoryId: 'x', name: 'X', ok: true })).toBe('Sin cambios');
  expect(runSummary({ categoryId: 'x', name: 'X', ok: true, linked: 2, sanctions: 1 })).toBe('2 partidos vinculados · 1 castigo');
});
