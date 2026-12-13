import { screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Entrenador from '../../src/web/pages/Entrenador';
import { WithMe } from '../../src/web/auth';
import { mockApi, renderAt } from './mock-api';

beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-10T12:00:00-03:00')); });

const match = (id: string, date: string, rival: string, over: any = {}) => ({
  id, categoryId: 'cat-ss', categoryName: 'Súper Senior', date, rival, kickoffTime: '10:50', field: '7', played: false, goalsFor: null, goalsAgainst: null,
  counts: { va: 2, no_va: 1, por_confirmar: 3, fuera: 0 }, attended: 0, yellows: 0, reds: 0, ...over,
});
const sp = (playerId: string, name: string, position: string, over: any = {}) => ({ playerId, name, nickname: null, position, positionName: null, injured: false, suspended: false, yellows: 0, played: 3, goals: 1, ...over });

it('carrusel de partidos, liga y plantel desplegable sin cuotas', async () => {
  mockApi({
    'GET /api/categories': { items: [{ id: 'cat-ss', name: 'Súper Senior', active: true }] },
    'GET /api/matches': { items: [
      match('m0', '2026-12-05', 'Cóndores', { played: true, goalsFor: 3, goalsAgainst: 3, attended: 14, yellows: 2, reds: 0 }),
      match('m1', '2026-12-12', 'Judiciales'),
      match('m2', '2026-12-19', 'Halcones'),
    ] },
    'GET /api/matches/stats': { seasonName: '2026', team: { played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 3, goalsAgainst: 3, performance: 33, cleanSheets: 0, last5: ['E'], avgPlayers: 14 }, players: [] },
    'GET /api/league': { configured: true, url: 'x', team: 'AGUILAS SSR', fetchedAt: '2026-12-10T10:00:00Z', crests: {}, groups: [{ name: 'A', rows: [
      { pos: 1, team: 'AGUILAS SSR', pts: 22, pj: 10, pg: 7, pe: 1, pp: 2, gf: 25, gc: 10, dg: 15, crest: null },
      { pos: 2, team: 'JUDICIALES', pts: 20, pj: 10, pg: 6, pe: 2, pp: 2, gf: 20, gc: 12, dg: 8, crest: null },
    ] }] },
    'GET /api/coach/squad': { total: 10, players: [sp('a', 'M. Barraza', 'AR'), sp('b', 'I. Rojas', 'LI'), sp('c', 'C. Vega', 'DFC', { suspended: true }), sp('d', 'P. Herrera', 'VC', { yellows: 2 })] },
  });
  renderAt('/deportivo/entrenador', '/deportivo/entrenador', <WithMe me={{ id: 'u', name: 'Rodrigo', role: 'dt', categoryIds: null, playerId: null }}><Entrenador /></WithMe>);
  const played = await screen.findByRole('article', { name: /Jugado vs Cóndores 05\/12/ });
  expect(within(played).getByText(/jugaron/)).toHaveTextContent('14 jugaron · 2 amarillas · 0 rojas');
  expect(within(played).getByRole('link', { name: 'Ver resumen ›' })).toHaveAttribute('href', '/deportivo/partidos/m0');
  const next = screen.getByRole('article', { name: /Próximo partido vs Judiciales 12\/12/ });
  expect(within(next).getByText('Faltan 2 días')).toBeInTheDocument();
  expect(within(next).getByRole('link', { name: 'Planificar partido' })).toHaveAttribute('href', '/deportivo/entrenador/partidos/m1/planificar');
  expect(within(next).getByRole('link', { name: 'Quién va vs Judiciales' })).toHaveAttribute('href', '/deportivo/entrenador/partidos/m1');
  const fut = screen.getByRole('article', { name: /Fecha siguiente vs Halcones 19\/12/ });
  expect(fut).toHaveTextContent('Disponibilidad desde el lunes 14/12');
  expect(within(fut).queryByText(/van/)).toBeNull();
  // liga desde la tabla
  expect(await screen.findByText('1°/2')).toBeInTheDocument();
  expect(screen.getByText('73%')).toBeInTheDocument();
  expect(screen.getAllByText('+15')).toHaveLength(1);
  expect(screen.getByText('Prom. GC').previousSibling).toHaveTextContent('1');
  const tbl = screen.getByRole('table');
  expect(within(tbl).getAllByRole('row')).toHaveLength(3);
  expect(within(tbl).getByText('Águilas').closest('tr')).toHaveClass('us');
  // plantel
  expect(await screen.findByText('Plantel · 4 jugadores · 1 fuera')).toBeInTheDocument();
  const def = screen.getByText('🛡️ Defensas').closest('details')!;
  expect(within(def).getByText('1 de 2')).toBeInTheDocument();
  expect(within(def).getByRole('link', { name: /I\. Rojas/ })).toHaveAttribute('href', '/deportivo/entrenador/jugadores/b');
  expect(within(def).getByText('🟥 suspendido')).toBeInTheDocument();
  expect(screen.getByLabelText('2 amarillas')).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('💰');
});

it('el resto del staff ve una línea con el próximo partido y el plantel, sin liga', async () => {
  mockApi({
    'GET /api/categories': { items: [{ id: 'cat-ss', name: 'Súper Senior', active: true }] },
    'GET /api/matches': { items: [match('m0', '2026-12-05', 'Cóndores', { played: true }), match('m1', '2026-12-12', 'Judiciales')] },
    'GET /api/league': { configured: false },
    'GET /api/coach/squad': { total: 1, players: [sp('a', 'M. Barraza', 'AR')] },
  });
  renderAt('/deportivo/entrenador', '/deportivo/entrenador', <Entrenador />);
  expect(await screen.findByText('vs Judiciales · sáb 12/12')).toBeInTheDocument();
  expect(screen.getByText('2 van · 1 no van · 3 por confirmar')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Planificar' })).toHaveAttribute('href', '/deportivo/entrenador/partidos/m1/planificar');
  expect(screen.queryByRole('article')).toBeNull();
  expect(screen.queryByRole('heading', { name: /^Liga/ })).toBeNull();
  expect(await screen.findByRole('heading', { name: /Plantel/ })).toBeInTheDocument();
});
