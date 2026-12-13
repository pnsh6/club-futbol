import { fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Me, Role } from '../../src/shared/access';
import { WithMe } from '../../src/web/auth';
import Inicio, { homeParts, longDate } from '../../src/web/pages/Inicio';
import { mockApi } from './mock-api';

const me = (role: Role): Me => ({ id: role, name: 'Fran Pérez', role, categoryIds: null, playerId: null });
const SS = [{ name: 'Súper Senior', role: 'principal' }];
const player = (id: string, o: Record<string, unknown> = {}) => ({
  id, fullName: `Jugador ${id}`, shortName: `J. ${id}`, rut: '1-9', age: 30, primaryPosition: null, status: 'activo',
  categories: SS, fee: { status: 'al_dia' }, docsAlert: null, photoUrl: null, ...o,
});
const match = (id: string, date: string, o: Record<string, unknown> = {}) => ({
  id, categoryId: 'ss', categoryName: 'Súper Senior', date, rival: 'Judiciales', kickoffTime: '10:50', field: '7', played: false,
  goalsFor: null, goalsAgainst: null, counts: { va: 7, no_va: 3, por_confirmar: 5, fuera: 0 }, attended: 0, yellows: 0, reds: 0, ...o,
});

function routes() {
  return mockApi({
    'GET /api/players': { items: [player('a', { status: 'lesionado' }), player('b', { fee: { status: 'atrasado', amountDue: 30000 } }), player('c', { docsAlert: 'vencido' })] },
    'GET /api/matches': { items: [match('m1', '2026-12-12'), match('m0', '2026-12-05', { rival: 'Halcones' })] },
    'GET /api/seasons': { items: [{ id: 's26', name: '2026', isCurrent: true }] },
    'GET /api/fees/month': { rows: [{ state: 'pagado', due: 0, categoryName: 'Súper Senior' }, { state: 'vencido', due: 20000, categoryName: 'Dorados' }], summary: {} },
    'GET /api/caja/summary': { available: 1240000, pending: 380000, overdue: 0, after: 0, upcoming: [{ expenseId: 'e1', description: 'Liga Norte', categoryName: 'Liga', kind: 'cuotas', seq: 4, of: 5, dueOn: '2026-12-15', amount: 120000, overdue: false }] },
    'GET /api/categories': { items: [{ id: 'ss', name: 'Súper Senior', active: true }, { id: 'dor', name: 'Dorados', active: true }] },
    'GET /api/league': (url: URL) => (url.searchParams.get('categoryId') === 'ss'
      ? { configured: true, url: 'x', team: 'AGUILAS SSR', fetchedAt: '', crests: {}, groups: [{ name: 'A', rows: [
        { pos: 1, team: 'HALCONES', crest: null, pts: 9, pj: 3, pg: 3, pe: 0, pp: 0, gf: 6, gc: 1, dg: 5, form: [] },
        { pos: 2, team: 'AGUILAS SSR', crest: null, pts: 6, pj: 3, pg: 2, pe: 0, pp: 1, gf: 4, gc: 2, dg: 2, form: [] },
        { pos: 3, team: 'JUDICIALES', crest: null, pts: 3, pj: 3, pg: 1, pe: 0, pp: 2, gf: 2, gc: 4, dg: -2, form: [] },
      ] }] }
      : { configured: false }),
    'GET /api/users': { items: [], players: { total: 3, withAccess: 1 } },
  });
}

const show = (role: Role) => render(
  <MemoryRouter initialEntries={['/']}><WithMe me={me(role)}><Routes><Route path="/" element={<Inicio />} /></Routes></WithMe></MemoryRouter>,
);

describe('inicio', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('fecha larga en español', () => {
    expect(longDate('2026-12-11')).toBe('Viernes 11 de diciembre');
  });

  it('partes por perfil', () => {
    expect(homeParts('admin')).toMatchObject({ sport: true, money: true, admin: true, users: true, acts: true });
    expect(homeParts('secretario')).toMatchObject({ sport: true, money: false, admin: true, users: false });
    expect(homeParts('directorio')).toMatchObject({ sport: true, money: true, admin: true, acts: false });
    expect(homeParts('contador')).toMatchObject({ sport: false, money: true, admin: false });
  });

  it('super usuario: partido, cifras, pendientes y accesos rápidos', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-11T15:00:00Z'), shouldAdvanceTime: true });
    routes();
    show('admin');
    expect(await screen.findByText('Hola, Fran')).toBeInTheDocument();
    expect(await screen.findByText('Próximo partido · Súper Senior')).toBeInTheDocument();
    expect(screen.getByText('Jugadores activos · Total').closest('a')).toHaveTextContent('3');
    expect(screen.getByText('Jugadores · Súper Senior').closest('a')).toHaveTextContent('3');
    expect(screen.queryByText('Jugadores · Dorados')).toBeNull();
    expect(screen.getByText('Cuotas de diciembre · Total').closest('a')).toHaveTextContent('1 de 2');
    expect(screen.getByText('Cuotas de diciembre · Súper Senior').closest('a')).toHaveTextContent('1 de 1');
    expect(screen.getByText('Cuotas de diciembre · Dorados').closest('a')).toHaveTextContent('Faltan $20.000');
    const liga = screen.getByRole('region', { name: 'Liga' });
    expect(within(liga).getByText('Liga · 1 categoría')).toBeInTheDocument();
    expect(within(liga).getByText('Liga · Súper Senior').closest('a')).toHaveTextContent('2° de 3');
    expect(liga.querySelector('table')).toBeNull();
    expect(screen.getByText('$1.240.000')).toBeInTheDocument();
    const tasks = screen.getByText('Para revisar').nextElementSibling as HTMLElement;
    expect(within(tasks).getByText('Confirmaciones del partido')).toBeInTheDocument();
    expect(within(tasks).getByText('Documentos vencidos o por vencer').closest('a')).toHaveAttribute('href', '/plantel?docs=alerta');
    expect(within(tasks).getByText('Planilla sin subir').closest('a')).toHaveAttribute('href', '/deportivo/partidos/m0/planilla');
    expect(within(tasks).getByText('Cuotas atrasadas').closest('a')).toHaveTextContent('$30.000');
    expect(within(tasks).getByText('Gasto por pagar').closest('a')).toHaveAttribute('href', '/finanzas/caja/gastos/e1');
    expect(within(tasks).getByText('Sin acceso a la app').closest('a')).toHaveTextContent('2 jugadores');
    expect(screen.getByRole('navigation', { name: 'Accesos rápidos' })).toHaveTextContent('Registrar pago');
  });

  it('secretario: sin dinero ni usuarios', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-11T15:00:00Z'), shouldAdvanceTime: true });
    const fetch = routes();
    show('secretario');
    expect(await screen.findByText('Partidos jugados')).toBeInTheDocument();
    expect(screen.queryByText('Cuotas atrasadas')).toBeNull();
    expect(screen.queryByText('Disponible en caja')).toBeNull();
    expect(screen.queryByText('Sin acceso a la app')).toBeNull();
    const called = fetch.mock.calls.map((c) => new URL(String(c[0]), 'http://x').pathname);
    expect(called).not.toContain('/api/caja/summary');
    expect(called).not.toContain('/api/fees/month');
    expect(screen.getByRole('region', { name: 'Jugadores activos' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Cuotas del mes' })).toBeNull();
    expect(called).not.toContain('/api/users');
  });

  it('pospone un aviso 7 días', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-11T15:00:00Z'), shouldAdvanceTime: true });
    routes();
    show('admin');
    expect(await screen.findByText('Cuotas atrasadas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recordar «Cuotas atrasadas» en 7 días' }));
    expect(screen.queryByText('Cuotas atrasadas')).toBeNull();
    expect(screen.getByText(/1 aviso pospuesto/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('club.snooze')!)).toEqual({ cuotas: '2026-12-18' });
  });

  it('directorio: solo lectura, sin accesos rápidos', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-11T15:00:00Z'), shouldAdvanceTime: true });
    routes();
    show('directorio');
    expect(await screen.findByText('Solo lectura')).toBeInTheDocument();
    expect(await screen.findByText('Cuotas atrasadas')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Accesos rápidos' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Convocatoria' })).toBeNull();
  });

  it('contador: solo dinero, sin partido', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-11T15:00:00Z'), shouldAdvanceTime: true });
    const fetch = routes();
    show('contador');
    expect(await screen.findByText('Con cuotas atrasadas')).toBeInTheDocument();
    expect(screen.queryByText(/Próximo partido/)).toBeNull();
    expect(screen.queryByText('Jugadores activos · Total')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Liga' })).toBeNull();
    expect(screen.queryByText('Documentos vencidos o por vencer')).toBeNull();
    expect(fetch.mock.calls.map((c) => new URL(String(c[0]), 'http://x').pathname)).not.toContain('/api/matches');
  });
});
