import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Me } from '../../src/shared/access';
import { todayInChile } from '../../src/shared/dates';
import { WithMe } from '../../src/web/auth';
import Club from '../../src/web/pages/jugador/Club';
import { ToastProvider } from '../../src/web/toast';
import { mockApi } from './mock-api';

const me: Me = { id: 'u', name: 'Juan', role: 'jugador', categoryIds: ['c1'], playerId: 'p1' };
const addDays = (n: number) => new Date(Date.parse(`${todayInChile()}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const match = (id: string, rival: string, date: string) => ({
  id, categoryId: 'c1', categoryName: 'Senior', date, rival, kickoffTime: '09:30', field: null, played: false, goalsFor: null, goalsAgainst: null,
  counts: { va: 0, no_va: 0, por_confirmar: 1, fuera: 0 }, attended: 0, yellows: 0, reds: 0,
});

describe('inicio del jugador', () => {
  it('un partido pasado sin resultado no tapa el próximo', async () => {
    const fetch = mockApi({
      'GET /api/matches': { items: [match('viejo', 'Judiciales', addDays(-7)), match('nuevo', 'Dorados FC', addDays(3))] },
      'GET /api/matches/:id/yo': { status: 'por_confirmar', open: true, blocked: null },
      'GET /api/league': { configured: false },
    });
    render(<MemoryRouter><ToastProvider><WithMe me={me}><Club /></WithMe></ToastProvider></MemoryRouter>);
    expect(await screen.findByRole('button', { name: /✓ Voy/ })).toBeInTheDocument();
    const urls = fetch.mock.calls.map(([u]) => String(u));
    expect(urls).toContain('/api/matches/nuevo/yo');
    expect(urls).not.toContain('/api/matches/viejo/yo');
  });
});
