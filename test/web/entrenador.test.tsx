import { screen, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import Entrenador from '../../src/web/pages/Entrenador';
import { mockApi, renderAt } from './mock-api';

beforeEach(() => localStorage.clear());

const row = (playerId: string, name: string, position: string | null, over: any = {}) => ({
  playerId, name, categoryName: 'Súper Senior', kind: 'plantel', status: 'por_confirmar', note: null, goalkeeper: position === 'AR', injured: false, owes: false, suspended: false,
  attended: false, goals: 0, yellow: 0, red: false, redGames: null, yellowsAfter: 0, position, positionName: null, ...over,
});

it('muestra disponibles por posición, aparte lesionados y suspendidos, y nunca las cuotas', async () => {
  mockApi({
    'GET /api/categories': { items: [{ id: 'cat-super-senior', name: 'Súper Senior', active: true }] },
    'GET /api/matches': { items: [{ id: 'm1', categoryId: 'cat-super-senior', categoryName: 'Súper Senior', date: '2026-12-12', rival: 'Judiciales', kickoffTime: '10:50', field: '7',
      played: false, goalsFor: null, goalsAgainst: null, counts: { va: 2, no_va: 1, por_confirmar: 1, fuera: 2 }, attended: 0 }] },
    'GET /api/matches/m1': { match: { id: 'm1' }, photos: [], rows: [
      row('a', 'M. Barraza', 'AR', { status: 'va' }), row('b', 'E. Fuentes', 'AR', { status: 'no_va' }),
      row('c', 'I. Rojas', 'LI', { status: 'va', owes: true }), row('d', 'P. Herrera', 'VC', { yellowsAfter: 2 }),
      row('e', 'C. Vega', 'DFC', { suspended: true }), row('f', 'J. Ramírez', 'VO', { injured: true }),
    ] },
    'GET /api/league': { configured: false },
  });
  renderAt('/deportivo/entrenador', '/deportivo/entrenador', <Entrenador />);
  expect(await screen.findByText('🥅 Arqueros')).toBeInTheDocument();
  expect(screen.getByText('🥅 Arqueros').parentElement).toHaveClass('short');
  expect(screen.getByText('1 de 2')).toBeInTheDocument();
  expect(screen.getByText('🛡️ Defensas').closest('.cg')).toHaveTextContent('I. Rojas');
  expect(screen.getByText('🛡️ Defensas').closest('.cg')).not.toHaveTextContent('C. Vega');
  expect(screen.getByLabelText('2 amarillas')).toBeInTheDocument();
  const out = screen.getByText('Lesionados y suspendidos · 2').nextElementSibling as HTMLElement;
  expect(within(out).getByText('C. Vega')).toBeInTheDocument();
  expect(within(out).getByText('lesionado')).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('💰');
  expect(screen.queryByRole('link', { name: 'Mensaje al DT' })).toBeNull();
  // la barra no cuenta lesionados ni suspendidos
  expect(screen.queryByText(/♿⚒️🟥/)).toBeNull();
});
