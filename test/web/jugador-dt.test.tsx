import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import JugadorDT from '../../src/web/pages/entrenador/JugadorDT';
import { mockApi, renderAt } from './mock-api';

it('detalle futbolístico sin cuotas, RUT ni contacto', async () => {
  mockApi({
    'GET /api/coach/players/p1': {
      player: { id: 'p1', firstNames: 'Ignacio', lastNames: 'Rojas Pérez', nickname: 'Nacho', photoUrl: null, age: 38, shirtNumber: 4, categoryId: 'c', categoryName: 'Súper Senior', position: 'LI', positionName: 'Lateral izquierdo', secondary: ['DFC'], status: 'activo', statusNote: null },
      condition: { injured: false, suspended: false, yellows: 2 },
      season: { name: '2026', played: 3, total: 4, goals: 1, yellow: 2, red: 0, league: { goals: 2, yellows: 2 } },
      next: { matchId: 'm1', date: '2026-12-12', rival: 'Judiciales', status: 'va' },
      matches: [{ matchId: 'm0', date: '2026-12-05', rival: 'Cóndores', goalsFor: 3, goalsAgainst: 3, attended: true, goals: 1, yellow: 1, red: false }],
      events: [{ kind: 'amarillas', date: '2026-12-05', text: '2 amarillas acumuladas' }],
    },
  });
  renderAt('/deportivo/entrenador/jugadores/p1', '/deportivo/entrenador/jugadores/:id', <JugadorDT />);
  expect(await screen.findByText('🟨🟨 2 amarillas · con la 3ª se pierde 1 fecha')).toBeInTheDocument();
  expect(screen.getByText('Súper Senior #4 · Lateral izquierdo · 38 años')).toBeInTheDocument();
  expect(screen.getByText('✅ va')).toBeInTheDocument();
  expect(screen.getByText('2 amarillas acumuladas')).toBeInTheDocument();
  expect(screen.getByText('vs Cóndores')).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent(/RUT|💰|cuota/i);
});
