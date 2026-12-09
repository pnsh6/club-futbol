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

it('muestra el próximo partido con conteos y los jugados con marcador', async () => {
  mockApi({
    'GET /api/categories': cats,
    'GET /api/matches': { items: [item({ id: 'a' }), item({ id: 'b', rival: 'Tribunales FC', date: '2026-12-05', played: true, goalsFor: 3, goalsAgainst: 1, attended: 13 })] },
  });
  renderAt('/deportivo', '/deportivo', <Partidos />);
  expect(await screen.findByText('Judiciales')).toBeInTheDocument();
  expect(screen.getByText('✅ 14 van')).toBeInTheDocument();
  expect(screen.getByText('Tribunales FC')).toBeInTheDocument();
  expect(screen.getByText('3 – 1')).toBeInTheDocument();
  expect(screen.getByText(/13 jugadores/)).toBeInTheDocument();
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
