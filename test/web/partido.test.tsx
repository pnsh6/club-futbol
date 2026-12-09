import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import Partido, { MensajePartido, PlanillaPartido } from '../../src/web/pages/Partido';
import { mockApi, renderAt } from './mock-api';

const row = (playerId: string, name: string, over: any = {}) => ({
  playerId, name, categoryName: 'Súper Senior', kind: 'plantel', status: 'por_confirmar', note: null, goalkeeper: false, injured: false, owes: false, suspended: false,
  attended: false, goals: 0, yellow: 0, red: false, redGames: null, yellowsAfter: 0, ...over,
});
const detail = (over: any = {}, rows?: any[]) => ({
  match: { id: 'm1', categoryId: 'cat-super-senior', categoryName: 'Súper Senior', date: '2026-12-12', rival: 'Judiciales', presentationTime: '08:45', kickoffTime: '09:30', field: '3', phrase: 'Vamos', played: false, goalsFor: null, goalsAgainst: null, ...over },
  rows: rows ?? [
    row('p1', 'Manu', { goalkeeper: true, status: 'va' }),
    row('p2', 'Cheo', { owes: true }),
    row('p3', 'Fabián P.', { injured: true }),
    row('p4', 'Gonza', { status: 'va' }),
  ],
  photos: [],
});

it('convocatoria: marcar estado y ver avisos', async () => {
  const fetch = mockApi({ 'GET /api/matches/m1': detail(), 'PUT /api/matches/m1/players/:pid': { ok: true } });
  renderAt('/deportivo/partidos/m1', '/deportivo/partidos/:id', <Partido />);
  const cheo = (await screen.findByText('Cheo')).closest('li')!;
  expect(within(cheo).getByText('💰 Debe cuotas')).toBeInTheDocument();
  await userEvent.click(within(cheo).getByRole('button', { name: /Va/ }));
  await waitFor(() => expect(fetch.mock.calls.some((c) => (c[1] as RequestInit)?.method === 'PUT')).toBe(true));
  const put = fetch.mock.calls.find((c) => (c[1] as RequestInit)?.method === 'PUT')!;
  expect(String(put[0])).toContain('/api/matches/m1/players/p2');
  expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({ status: 'va' });
  const fabian = screen.getByText('Fabián P.').closest('li')!;
  expect(within(fabian).queryByRole('button', { name: /Va/ })).toBeNull();
  expect(within(fabian).getByText(/Lesionado/)).toBeInTheDocument();
});

it('mensaje para el DT con botón de WhatsApp', async () => {
  mockApi({ 'GET /api/matches/m1': detail() });
  renderAt('/deportivo/partidos/m1/mensaje', '/deportivo/partidos/:id/mensaje', <MensajePartido />);
  expect(await screen.findByText(/🆚 JUDICIALES/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Abrir WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
});

it('planilla: parte con los que van, desmarcar y guardar', async () => {
  const fetch = mockApi({ 'GET /api/matches/m1': detail(), 'PUT /api/matches/m1/sheet': { ok: true } });
  renderAt('/deportivo/partidos/m1/planilla', '/deportivo/partidos/:id/planilla', <PlanillaPartido />);
  const manu = await screen.findByRole('checkbox', { name: 'Manu' });
  expect(manu).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Gonza' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Cheo' })).not.toBeChecked();
  await userEvent.click(manu);
  await userEvent.type(screen.getByLabelText('Goles del club'), '3');
  await userEvent.type(screen.getByLabelText('Goles del rival'), '1');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(screen.getByText('otra página')).toBeInTheDocument());
  const put = fetch.mock.calls.find((c) => (c[1] as RequestInit)?.method === 'PUT')!;
  expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({
    goalsFor: 3, goalsAgainst: 1, players: [{ playerId: 'p4', goals: 0, yellow: 0, red: false, redGames: null }],
  });
});

it('resumen del partido jugado: solo quiénes fueron', async () => {
  const rows = [
    row('p1', 'Manu', { attended: true }),
    row('p4', 'Gonza', { attended: true, goals: 2 }),
    row('p5', 'Mario', { attended: true, red: true, redGames: 2 }),
    row('p2', 'Cheo', { status: 'va' }),
  ];
  mockApi({ 'GET /api/matches/m1': detail({ played: true, goalsFor: 3, goalsAgainst: 1 }, rows) });
  renderAt('/deportivo/partidos/m1', '/deportivo/partidos/:id', <Partido />);
  expect(await screen.findByText('3 – 1')).toBeInTheDocument();
  expect(screen.getByText('Ganado')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Asistencia · 3 jugadores' })).toBeInTheDocument();
  expect(screen.queryByText('Cheo')).toBeNull();
  expect(screen.getByText('Suspendido 2 partidos')).toBeInTheDocument();
  expect(screen.getByText('⚽⚽')).toBeInTheDocument();
});
