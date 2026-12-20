import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import Partidos, { NuevoPartido } from '../../src/web/pages/Partidos';
import { mockApi, renderAt } from './mock-api';

const cats = { items: [
  { id: 'cat-super-senior', name: 'Súper Senior', active: true },
  { id: 'cat-dorados', name: 'Dorados', active: true },
] };
const item = (over: any) => ({ id: 'm', categoryId: 'cat-super-senior', categoryName: 'Súper Senior', date: '2026-12-12', rival: 'Judiciales', kickoffTime: '09:30', field: '3',
  played: false, goalsFor: null, goalsAgainst: null, counts: { va: 14, no_va: 2, por_confirmar: 3, fuera: 2 }, attended: 0, ...over });

beforeEach(() => localStorage.clear());

const LEAGUE = {
  configured: true, url: 'https://liganorte.cl/homepage/super-sr-a/', team: 'AGUILAS SSR', fetchedAt: '2026-12-09T20:00:00Z',
  crests: { 'AGUILAS SSR': 'https://x/a.png', 'JUDICIALES SSR': 'https://x/j.png' },
  groups: [
    { name: 'FINAL DEL AÑO SSR A', rows: [{ pos: 1, team: 'MARCONI SSR', crest: null, pts: 3, pj: 1, pg: 1, pe: 0, pp: 0, gf: 2, gc: 0, dg: 2, form: ['G'] }] },
    { name: 'DECENSOS PARTIDOS IDA', rows: [
      { pos: 1, team: 'AGUILAS SSR', crest: 'https://x/a.png', pts: 1, pj: 1, pg: 0, pe: 1, pp: 0, gf: 3, gc: 3, dg: 0, form: ['E'] },
      { pos: 2, team: 'JUDICIALES SSR', crest: 'https://x/j.png', pts: 1, pj: 1, pg: 0, pe: 1, pp: 0, gf: 3, gc: 3, dg: 0, form: ['E'] },
    ] },
  ],
};
const STATS = {
  seasonName: '2026',
  team: { played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 4, goalsAgainst: 3, performance: 44, cleanSheets: 1, last5: ['G', 'E', 'P'], avgPlayers: 13 },
  players: [
    { playerId: 'p1', name: 'G. Núñez', goals: 3, attended: 3, yellow: 0, red: 0 },
    { playerId: 'p2', name: 'P. Herrera', goals: 1, attended: 2, yellow: 2, red: 1 },
  ],
};

it('muestra el próximo partido, la tabla de la liga con escudos, el rendimiento y los jugados', async () => {
  mockApi({
    'GET /api/categories': cats,
    'GET /api/matches': { items: [item({ id: 'a' }), item({ id: 'b', rival: 'Tribunales FC', date: '2026-12-05', played: true, goalsFor: 3, goalsAgainst: 1, attended: 13 })] },
    'GET /api/league': LEAGUE,
    'GET /api/matches/stats': STATS,
  });
  renderAt('/deportivo', '/deportivo', <Partidos />);
  expect(await screen.findByText('Judiciales', { selector: '.teams strong' })).toBeInTheDocument();
  expect(screen.getByText('14 van')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Mensaje al DT' })).toHaveAttribute('href', '/deportivo/partidos/a/mensaje');
  // tabla: abre el grupo donde está el equipo
  expect(await screen.findByRole('tab', { name: 'Decensos partidos ida', selected: true })).toBeInTheDocument();
  expect(screen.getByText('Águilas va primero')).toBeInTheDocument();
  expect(await screen.findByText(/empatado en puntos con Judiciales/)).toBeInTheDocument();
  expect(screen.getByText('Aguilas').closest('tr')).toHaveClass('us');
  // escudo del rival tomado de la liga
  const hero = screen.getByText('Judiciales', { selector: '.teams strong' }).parentElement!;
  expect(hero.querySelector('img')).toHaveAttribute('src', 'https://x/j.png');
  await userEvent.click(screen.getByRole('tab', { name: 'Final del año ssr a' }));
  expect(screen.getByText('Marconi')).toBeInTheDocument();
  // rendimiento
  expect(await screen.findByText('Rendimiento 2026')).toBeInTheDocument();
  expect(screen.getByText('44%')).toBeInTheDocument();
  expect(screen.getByText('G. Núñez')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: '📋 Asistencia' }));
  expect(screen.getByText('3 de 3')).toBeInTheDocument();
  // jugados
  expect(screen.getByText('Tribunales FC')).toBeInTheDocument();
  expect(screen.getByText('3 – 1')).toBeInTheDocument();
  expect(screen.getByText('13 jugadores')).toBeInTheDocument();
});

it('sin página de la liga ni partidos jugados, explica qué falta', async () => {
  mockApi({
    'GET /api/categories': cats,
    'GET /api/matches': { items: [] },
    'GET /api/league': { configured: false },
    'GET /api/matches/stats': { seasonName: '2026', team: { ...STATS.team, played: 0 }, players: [] },
  });
  renderAt('/deportivo', '/deportivo', <Partidos />);
  expect(await screen.findByText('No hay próximo partido.')).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Configuración › Liga y partidos' })).toBeInTheDocument();
  expect(await screen.findByText(/Aparece cuando subas la planilla/)).toBeInTheDocument();
});

it('cuenta los días que faltan', async () => {
  const { countdown } = await import('../../src/web/pages/Partidos');
  expect(countdown('2026-12-09', '2026-12-12')).toBe('Faltan 3 días');
  expect(countdown('2026-12-09', '2026-12-10')).toBe('Mañana');
  expect(countdown('2026-12-09', '2026-12-09')).toBe('Hoy');
});

it('crea un partido y abre la convocatoria', async () => {
  const fetch = mockApi({ 'GET /api/categories': cats, 'POST /api/matches': { id: 'nuevo1' } });
  renderAt('/deportivo/partidos/nuevo', '/deportivo/partidos/nuevo', <NuevoPartido />);
  await userEvent.click(await screen.findByRole('radio', { name: 'Súper Senior' }));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar partido' }));
  expect(await screen.findByText('Escribe el rival')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Rival *'), 'Judiciales');
  await userEvent.clear(screen.getByLabelText('Fecha *'));
  await userEvent.type(screen.getByLabelText('Fecha *'), '2026-12-12');
  await userEvent.type(screen.getByLabelText('Cancha'), '3');
  await userEvent.type(screen.getByLabelText('Presentación'), '08:45');
  await userEvent.type(screen.getByLabelText('Partido'), '09:30');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar partido' }));
  await waitFor(() => expect(screen.getByText('otra página')).toBeInTheDocument());
  const post = fetch.mock.calls.find((c) => (c[1] as RequestInit)?.method === 'POST')!;
  expect(JSON.parse((post[1] as RequestInit).body as string)).toEqual({
    categoryId: 'cat-super-senior', date: '2026-12-12', rival: 'Judiciales', presentationTime: '08:45', kickoffTime: '09:30', field: '3', phrase: null,
  });
});
