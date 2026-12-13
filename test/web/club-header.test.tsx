import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ClubHeader, areaFor, sectionFor } from '../../src/web/components/ClubHeader';
import { CLUB } from '../../src/web/club';

describe('header del club', () => {
  it('área Deportivo con su submenú', () => {
    expect(areaFor('/deportivo')).toBe('Deportivo');
    expect(areaFor('/deportivo/partidos/x')).toBe('Deportivo');
    expect(sectionFor('/deportivo')).toBe('Partidos');
    expect(sectionFor('/deportivo/entrenador')).toBe('Entrenador');
    expect(sectionFor('/deportivo/partidos/nuevo')).toBe('Nuevo partido');
    expect(sectionFor('/deportivo/partidos/abc')).toBe('Partido');
    expect(sectionFor('/deportivo/partidos/abc/editar')).toBe('Editar partido');
    expect(sectionFor('/deportivo/partidos/abc/mensaje')).toBe('Mensaje del partido');
    expect(sectionFor('/deportivo/partidos/abc/planilla')).toBe('Planilla');
    render(<MemoryRouter initialEntries={['/deportivo/partidos/abc']}><ClubHeader /></MemoryRouter>);
    expect(screen.getByRole('navigation', { name: 'Secciones' }).querySelectorAll('a')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Deportivo' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('navigation', { name: 'Deportivo' })).toHaveTextContent('Partidos');
  });
  it('nombra la sección según la ruta', () => {
    expect(sectionFor('/')).toBe('Inicio');
    expect(sectionFor('/plantel')).toBe('Plantel');
    expect(sectionFor('/jugadores/nuevo')).toBe('Nuevo jugador');
    expect(sectionFor('/jugadores/abc')).toBe('Ficha del jugador');
    expect(sectionFor('/jugadores/abc/editar')).toBe('Editar jugador');
    expect(sectionFor('/catalogo')).toBe('Categorías');
    expect(sectionFor('/importar')).toBe('Importar jugadores');
    expect(sectionFor('/nomina')).toBe('Nómina');
    expect(sectionFor('/finanzas')).toBe('Cuotas del mes');
    expect(sectionFor('/finanzas/jugadores')).toBe('Pagos por jugador');
    expect(sectionFor('/finanzas/jugadores/abc')).toBe('Pagos del jugador');
    expect(sectionFor('/finanzas/configuracion')).toBe('Ajustes');
    expect(sectionFor('/finanzas/caja')).toBe('Caja del club');
    expect(sectionFor('/finanzas/caja/gastos/nuevo')).toBe('Nuevo gasto');
    expect(sectionFor('/finanzas/caja/gastos/abc')).toBe('Gasto');
  });
  it('separa Plantel y Finanzas, cada una con su submenú', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/plantel']}><ClubHeader /></MemoryRouter>);
    const main = screen.getByRole('navigation', { name: 'Secciones' });
    expect(main).toHaveTextContent('Plantel');
    expect(main).toHaveTextContent('Finanzas');
    expect(within(main).getByRole('link', { name: 'Plantel' })).toHaveAttribute('aria-current', 'page');
    const sub = screen.getByRole('navigation', { name: 'Plantel' });
    expect(sub).toHaveTextContent('Plantel');
    expect(sub).toHaveTextContent('Categorías');
    expect(sub).not.toHaveTextContent('Cuotas');
    unmount();
    render(<MemoryRouter initialEntries={['/finanzas/jugadores/x']}><ClubHeader /></MemoryRouter>);
    expect(within(screen.getByRole('navigation', { name: 'Secciones' })).getByRole('link', { name: 'Finanzas' })).toHaveAttribute('aria-current', 'page');
    const fin = screen.getByRole('navigation', { name: 'Finanzas' });
    expect(fin).toHaveTextContent('Cuotas');
    expect(fin).toHaveTextContent('Jugadores');
    expect(fin).toHaveTextContent('Caja');
    expect(fin).toHaveTextContent('Ajustes');
  });
  it('muestra logo, nombre del club y sección', () => {
    render(<MemoryRouter initialEntries={['/catalogo']}><ClubHeader /></MemoryRouter>);
    expect(screen.getByRole('img', { name: `Escudo de ${CLUB.name}` })).toBeInTheDocument();
    expect(screen.getByText(CLUB.name)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Categorías' })).toBeInTheDocument();
  });
  it('barra de abajo por perfil y buscador', async () => {
    render(<MemoryRouter initialEntries={['/finanzas/caja']}><ClubHeader /></MemoryRouter>);
    const bar = screen.getByRole('navigation', { name: 'Menú principal' });
    expect(within(bar).getAllByRole('link').map((a) => a.textContent)).toEqual(['Inicio', 'Plantel', 'Finanzas', 'Partidos']);
    expect(within(bar).getByRole('link', { name: 'Finanzas' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(bar).getByRole('button', { name: 'Más' }));
    const more = screen.getByRole('dialog', { name: 'Más' });
    expect(within(more).getByRole('link', { name: /Entrenador/ })).toHaveAttribute('href', '/deportivo/entrenador');
    expect(within(more).getByRole('link', { name: /Usuarios y accesos/ })).toBeInTheDocument();
  });
  it('la barra de abajo se achica al bajar y vuelve al subir', async () => {
    render(<MemoryRouter initialEntries={['/plantel']}><ClubHeader /></MemoryRouter>);
    const bar = screen.getByRole('navigation', { name: 'Menú principal' });
    const scroll = async (y: number) => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }); fireEvent.scroll(window); await new Promise((r) => setTimeout(r, 30)); };
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 5000, configurable: true });
    await scroll(100);
    await scroll(300);
    expect(bar).toHaveClass('mini');
    await scroll(200);
    expect(bar).not.toHaveClass('mini');
    await scroll(0);
  });
});
