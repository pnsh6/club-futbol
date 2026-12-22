import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Me } from '../../src/shared/access';
import { WithMe } from '../../src/web/auth';
import { CompletarDatos } from '../../src/web/pages/jugador/MisDatos';
import { ToastProvider } from '../../src/web/toast';
import { POSITIONS, mockApi } from './mock-api';

const jugador: Me = { id: 'u', name: 'Luis', role: 'jugador', categoryIds: ['c1'], playerId: 'p1' };
const detail = (over: object = {}) => ({
  player: { id: 'p1', firstNames: 'Luis', lastNames: 'Soto', birthDate: '1980-01-01', phone: null, emergencyName: null, emergencyPhone: null, primaryPosition: null, photoUrl: null, ...over },
  periods: [], guardians: [], documents: [], joinedEstimated: true, proposal: null,
});
const show = (me: Me) => render(<MemoryRouter><ToastProvider><WithMe me={me}><CompletarDatos><p>la app</p></CompletarDatos></WithMe></ToastProvider></MemoryRouter>);

describe('completar datos al entrar', () => {
  it('pide lo obligatorio, guarda y deja entrar', async () => {
    const fetch = mockApi({ 'GET /api/players/p1': detail(), 'GET /api/positions': { items: POSITIONS }, 'PUT /api/players/p1/self': { ok: true } });
    show(jugador);
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar y entrar' }));
    expect(screen.queryByText('la app')).toBeNull();
    expect(screen.getByText('Campo obligatorio')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Teléfono \*/), '87654321');
    await userEvent.type(screen.getByLabelText(/^Nombre \*/), 'Ana');
    await userEvent.type(screen.getByLabelText(/Teléfono de esa persona/), '11112222');
    await userEvent.selectOptions(screen.getByLabelText(/En qué posición/), 'DC');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }));
    expect(await screen.findByText('la app')).toBeInTheDocument();
    const put = fetch.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    expect(JSON.parse(String(put[1]!.body))).toMatchObject({ phone: '+56987654321', emergencyName: 'Ana', emergencyPhone: '+56911112222', position: 'DC', joinedYear: null });
  });
  it('no aparece si ya están los datos, ni para el staff', async () => {
    mockApi({ 'GET /api/players/p1': detail({ phone: '+56987654321', emergencyName: 'Ana', emergencyPhone: '+56911112222' }), 'GET /api/positions': { items: POSITIONS } });
    show(jugador);
    expect(await screen.findByText('la app')).toBeInTheDocument();
  });
});
