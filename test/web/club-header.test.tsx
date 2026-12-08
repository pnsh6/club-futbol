import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ClubHeader, sectionFor } from '../../src/web/components/ClubHeader';
import { CLUB } from '../../src/web/club';

describe('header del club', () => {
  it('nombra la sección según la ruta', () => {
    expect(sectionFor('/')).toBe('Plantel');
    expect(sectionFor('/jugadores/nuevo')).toBe('Nuevo jugador');
    expect(sectionFor('/jugadores/abc')).toBe('Ficha del jugador');
    expect(sectionFor('/jugadores/abc/editar')).toBe('Editar jugador');
    expect(sectionFor('/catalogo')).toBe('Categorías');
    expect(sectionFor('/importar')).toBe('Importar jugadores');
    expect(sectionFor('/nomina')).toBe('Nómina');
    expect(sectionFor('/finanzas')).toBe('Cuotas del mes');
    expect(sectionFor('/finanzas/jugadores')).toBe('Pagos por jugador');
    expect(sectionFor('/finanzas/jugadores/abc')).toBe('Pagos del jugador');
    expect(sectionFor('/finanzas/configuracion')).toBe('Configuración de cuotas');
  });
  it('separa Administración y Finanzas, cada una con su submenú', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/']}><ClubHeader /></MemoryRouter>);
    const main = screen.getByRole('navigation', { name: 'Secciones' });
    expect(main).toHaveTextContent('Administración');
    expect(main).toHaveTextContent('Finanzas');
    expect(screen.getByRole('link', { name: 'Administración' })).toHaveAttribute('aria-current', 'page');
    const sub = screen.getByRole('navigation', { name: 'Administración' });
    expect(sub).toHaveTextContent('Plantel');
    expect(sub).toHaveTextContent('Categorías');
    expect(sub).not.toHaveTextContent('Cuotas');
    unmount();
    render(<MemoryRouter initialEntries={['/finanzas/jugadores/x']}><ClubHeader /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Finanzas' })).toHaveAttribute('aria-current', 'page');
    const fin = screen.getByRole('navigation', { name: 'Finanzas' });
    expect(fin).toHaveTextContent('Cuotas del mes');
    expect(fin).toHaveTextContent('Jugadores');
    expect(fin).toHaveTextContent('Configuración');
  });
  it('muestra logo, nombre del club y sección', () => {
    render(<MemoryRouter initialEntries={['/catalogo']}><ClubHeader /></MemoryRouter>);
    expect(screen.getByRole('img', { name: `Escudo de ${CLUB.name}` })).toBeInTheDocument();
    expect(screen.getByText(CLUB.name)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Categorías' })).toBeInTheDocument();
  });
});
