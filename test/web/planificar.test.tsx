import { act, fireEvent, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import Planificar from '../../src/web/pages/entrenador/Planificar';
import { mockApi, renderAt } from './mock-api';

const row = (playerId: string, name: string, position: string, status: string, over: any = {}) => ({
  playerId, name, categoryName: 'Súper Senior', kind: 'plantel', status, note: null, goalkeeper: position === 'AR', injured: false, owes: false, suspended: false,
  attended: false, goals: 0, yellow: 0, red: false, redGames: null, yellowsAfter: 0, position, positionName: null, ...over,
});

it('arma la formación, ubica jugadores, la banca son los confirmados sin ubicar y guarda', async () => {
  const saves: any[] = [];
  const fetchMock = mockApi({
    'GET /api/matches/m1': { match: { id: 'm1', date: '2026-12-12', rival: 'Judiciales', field: '7', played: false }, photos: [], rows: [
      row('a', 'M. Barraza', 'AR', 'va'), row('b', 'I. Rojas', 'LI', 'va'), row('c', 'P. Herrera', 'VC', 'va'),
      row('d', 'J. Soto', 'DC', 'por_confirmar'), row('e', 'C. Vega', 'DFC', 'va', { injured: true }), row('f', 'L. Díaz', 'VO', 'no_va'),
    ] },
    'GET /api/matches/m1/plan': { plan: null },
    'GET /api/formations': { items: [] },
    'PUT /api/matches/m1/plan': (_u: URL, init: RequestInit) => { saves.push(JSON.parse(String(init.body))); return { ok: true }; },
  });
  renderAt('/deportivo/entrenador/partidos/m1/planificar', '/deportivo/entrenador/partidos/:id/planificar', <Planificar />);
  expect(await screen.findByText('Formación · 4-4-2')).toBeInTheDocument();
  expect(screen.getByText('Banca · 3')).toBeInTheDocument();
  expect(screen.getByText('Por confirmar: J. Soto')).toBeInTheDocument();
  // ubicar al arquero
  fireEvent.click(screen.getByRole('button', { name: 'Puesto 1 vacío' }));
  const picker = screen.getByRole('dialog', { name: 'Elegir jugador' });
  expect(within(picker).queryByText('C. Vega')).toBeNull();
  expect(within(picker).queryByText('L. Díaz')).toBeNull();
  fireEvent.click(within(picker).getByText('M. Barraza'));
  expect(screen.getByRole('button', { name: 'Puesto 1: M. Barraza' })).toBeInTheDocument();
  expect(screen.getByText('Banca · 2')).toBeInTheDocument();
  // formación personalizada 1-3-2-1-2-2
  fireEvent.click(screen.getByRole('button', { name: 'Personalizada' }));
  fireEvent.click(screen.getByRole('button', { name: 'Quitar uno en Defensa' }));
  expect(screen.getByText(/1-3-4-2 · 10 de 11 jugadores · faltan 1/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Agregar línea' }));
  expect(screen.getByText(/1-3-4-2-1 · 11 de 11/)).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^Puesto \d+/ })).toHaveLength(11);
  await act(async () => { await new Promise((r) => setTimeout(r, 900)); });
  expect(saves.at(-1)).toEqual({ lines: [1, 3, 4, 2, 1], slots: ['a', null, null, null, null, null, null, null, null, null, null], notes: null });
  expect(screen.getByRole('button', { name: 'Guardar formación 1-3-4-2-1' })).toBeInTheDocument();
  const wa = screen.getByRole('link', { name: 'Compartir formación por WhatsApp' }).getAttribute('href')!;
  expect(decodeURIComponent(wa)).toContain('Banca: I. Rojas, P. Herrera');
  expect(fetchMock).toHaveBeenCalled();
});
