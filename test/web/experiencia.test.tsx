import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { backFor } from '../../src/web/components/ClubHeader';
import { QuienPago } from '../../src/web/components/QuienPago';
import { Buscador } from '../../src/web/components/Buscador';
import { WithMe } from '../../src/web/auth';
import { dayDate, formatDate } from '../../src/web/labels';
import { ToastProvider, useToast } from '../../src/web/toast';
import { mockApi } from './mock-api';

describe('volver', () => {
  it('cada pantalla de detalle sabe adónde vuelve', () => {
    expect(backFor('/jugadores/p1')).toEqual({ to: '/plantel', label: 'Plantel' });
    expect(backFor('/jugadores/p1/editar')).toEqual({ to: '/jugadores/p1', label: 'Ficha' });
    expect(backFor('/finanzas/jugadores/p1')).toEqual({ to: '/finanzas/jugadores', label: 'Jugadores' });
    expect(backFor('/finanzas/caja/gastos/e1')).toEqual({ to: '/finanzas/caja', label: 'Caja' });
    expect(backFor('/deportivo/partidos/m1')).toEqual({ to: '/deportivo', label: 'Partidos' });
    expect(backFor('/deportivo/partidos/m1/planilla')).toEqual({ to: '/deportivo/partidos/m1', label: 'Partido' });
    expect(backFor('/deportivo/entrenador/jugadores/p1')).toEqual({ to: '/deportivo/entrenador', label: 'Entrenador' });
    // pantallas principales: sin volver
    for (const p of ['/', '/plantel', '/finanzas', '/finanzas/caja', '/deportivo', '/deportivo/entrenador', '/club']) expect(backFor(p)).toBeNull();
  });
});

describe('fechas', () => {
  it('lista: día y fecha corta, con año solo si es otro', () => {
    expect(dayDate('2026-12-12', '2026-12-13')).toBe('sáb 12/12');
    expect(dayDate('2025-03-30', '2026-12-13')).toBe('dom 30/03/2025');
    expect(formatDate('1998-04-10')).toBe('10/04/1998');
  });
});

function Probe() {
  const l = useLocation();
  return <p data-testid="loc">{l.pathname}{l.search}</p>;
}

describe('¿quién pagó?', () => {
  it('muestra primero a los que deben, busca y abre la hoja de pago', async () => {
    const p = (id: string, name: string, fee: Record<string, unknown>) => ({ id, fullName: name, shortName: name, rut: `${id}-9`, age: 30, primaryPosition: null, status: 'activo', categories: [{ name: 'Senior', role: 'principal' }], fee, docsAlert: null, photoUrl: null });
    mockApi({ 'GET /api/players': { items: [p('1', 'Ana Al Día', { status: 'al_dia' }), p('2', 'Beto Poco', { status: 'atrasado', amountDue: 15000 }), p('3', 'Carla Mucho', { status: 'atrasado', amountDue: 90000 })] } });
    render(<MemoryRouter><Routes><Route path="*" element={<><QuienPago onClose={() => {}} /><Probe /></>} /></Routes></MemoryRouter>);
    const dialog = await screen.findByRole('dialog', { name: '¿Quién pagó?' });
    await screen.findByText('Carla Mucho');
    const names = within(dialog).getAllByRole('button').map((b) => b.textContent ?? '').filter((t) => /Mucho|Poco|Al Día/.test(t));
    expect(names[0]).toMatch(/Carla Mucho.*Debe \$90\.000/);
    expect(names[1]).toMatch(/Beto Poco/);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar jugador' }), 'beto');
    expect(screen.queryByText('Carla Mucho')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Beto Poco/ }));
    expect(screen.getByTestId('loc')).toHaveTextContent('/finanzas/jugadores/2?pagar=1');
  });
});

describe('avisos', () => {
  it('muestra el aviso y permite deshacer', async () => {
    let undone = false;
    function Btn() {
      const toast = useToast();
      return <button type="button" onClick={() => toast('Pago de $15.000 registrado', { undo: () => { undone = true; } })}>Guardar</button>;
    }
    render(<ToastProvider><Btn /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pago de $15.000 registrado');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Deshacer' })); });
    expect(undone).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('Listo, se deshizo.');
  });
});

describe('categoría única', () => {
  it('se recuerda entre pantallas y "Todas" solo donde tiene sentido', async () => {
    const { CategoryTabs, useCategory } = await import('../../src/web/components/CategoryTabs');
    const cats = [{ id: 'a', name: 'Senior' }, { id: 'b', name: 'Dorados' }];
    function Screen({ all }: { all: boolean }) {
      const [v, set] = useCategory(cats, all);
      return <><CategoryTabs cats={cats} value={v} onChange={set} allowAll={all} /><p data-testid="v">{v || 'todas'}</p></>;
    }
    const one = render(<Screen all />);
    expect(screen.getByTestId('v')).toHaveTextContent('todas');
    fireEvent.click(screen.getByRole('tab', { name: 'Dorados' }));
    one.unmount();
    // otra pantalla, sin "Todas": llega con Dorados
    const two = render(<Screen all={false} />);
    expect(screen.queryByRole('tab', { name: 'Todas' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Dorados' })).toHaveAttribute('aria-selected', 'true');
    two.unmount();
    localStorage.setItem('club.categoryId', '');
    render(<Screen all={false} />);
    expect(screen.getByTestId('v')).toHaveTextContent('a');
  });
});

describe('buscador de jugadores', () => {
  const p = (id: string, name: string, fee: Record<string, unknown>) => ({ id, fullName: name, shortName: name, rut: `16.745.84${id}-7`, age: 30, primaryPosition: null, status: 'activo', categories: [{ name: 'Senior', role: 'principal' }], fee, docsAlert: null, photoUrl: null });
  const players = { 'GET /api/players': { items: [p('1', 'Pedro Soto', { status: 'al_dia' }), p('2', 'Pablo Cerda', { status: 'atrasado', amountDue: 30000 })] } };
  it('busca por nombre o RUT y ofrece ficha y pagos según el perfil', async () => {
    mockApi(players);
    const { unmount } = render(<MemoryRouter><Buscador onClose={() => {}} /></MemoryRouter>);
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Buscar jugador' }), 'cerda');
    expect(await screen.findByText(/Senior · Debe \$30\.000/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ficha de Pablo Cerda' })).toHaveAttribute('href', '/jugadores/2');
    expect(screen.getByRole('link', { name: 'Pagos de Pablo Cerda' })).toHaveAttribute('href', '/finanzas/jugadores/2');
    expect(screen.queryByText('Pedro Soto')).toBeNull();
    unmount();
    mockApi(players);
    render(<MemoryRouter><WithMe me={{ id: 'u', name: 'Ana', role: 'secretario', categoryIds: null, playerId: null }}><Buscador onClose={() => {}} /></WithMe></MemoryRouter>);
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Buscar jugador' }), '16745841');
    expect(await screen.findByText('Pedro Soto')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ficha de Pedro Soto' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pagos de/ })).toBeNull();
  });
});
