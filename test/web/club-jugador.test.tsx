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

  const show = (who: Me, routes: Record<string, unknown>) => {
    mockApi(routes as never);
    render(<MemoryRouter><ToastProvider><WithMe me={who}><Club /></WithMe></ToastProvider></MemoryRouter>);
  };
  const soon = () => ({ ...match('hoy', 'Judiciales', todayInChile()), presentationTime: '10:05', mine: { status: 'por_confirmar', blocked: false, attended: false, goals: 0, yellow: 0, red: false } });

  it('realza solo el de esta semana, con la hora de presentación; los demás van en tarjeta normal', async () => {
    show(me, {
      'GET /api/matches': { items: [soon(), match('lejos', 'Los Robles', addDays(20)), { ...match('ya', 'Unión Norte', addDays(-7)), played: true, goalsFor: 3, goalsAgainst: 1, mine: { status: 'va', blocked: false, attended: true, goals: 1, yellow: 0, red: false } }] },
      'GET /api/matches/:id/yo': { status: 'por_confirmar', open: true, blocked: null },
      'GET /api/league': { configured: false },
    });
    const hot = await screen.findByRole('article', { name: /Judiciales/ });
    expect(hot).toHaveClass('hero');
    expect(hot).toHaveTextContent('Presentación');
    expect(screen.getByRole('article', { name: /Los Robles/ })).toHaveClass('cc');
    const past = screen.getByRole('link', { name: /Resumen.*Unión Norte/ });
    expect(past).toHaveAttribute('href', '/club/partidos/ya');
    expect(past).toHaveTextContent('Jugaste · 1 gol');
  });

  it('con dos categorías muestra pestañas y avisa dónde falta confirmar', async () => {
    show({ ...me, categoryIds: ['c1', 'c2'] }, {
      'GET /api/categories': { items: [{ id: 'c1', name: 'Senior' }, { id: 'c2', name: 'Junior' }] },
      'GET /api/matches': { items: [soon()] },
      'GET /api/matches/:id/yo': { status: 'por_confirmar', open: true, blocked: null },
      'GET /api/league': { configured: false },
    });
    expect(await screen.findByRole('tab', { name: /Junior/ })).toBeInTheDocument();
    expect(await screen.findAllByRole('img', { name: 'por confirmar' })).toHaveLength(2);
  });

  it('sin partidos lo explica al jugador', async () => {
    show(me, { 'GET /api/matches': { items: [] }, 'GET /api/league': { configured: false } });
    expect(await screen.findByText('Todavía no hay partidos')).toBeInTheDocument();
    expect(await screen.findByText(/cuando parta el campeonato/)).toBeInTheDocument();
    expect(screen.queryByText(/planilla/)).not.toBeInTheDocument();
  });

  it('muestra el partido al que va de apoyo, con su categoría, y deja confirmar', async () => {
    show(me, {
      'GET /api/matches': { items: [] },
      'GET /api/matches/apoyo': { items: [{ ...soon(), categoryId: 'c9', categoryName: 'Dorados' }] },
      'GET /api/matches/:id/yo': { status: 'por_confirmar', open: true, blocked: null },
      'GET /api/league': { configured: false },
    });
    expect(await screen.findByText('Apoyo a Dorados')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /✓ Voy/ })).toBeInTheDocument();
  });
});
