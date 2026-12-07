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
  });
  it('muestra logo, nombre del club y sección', () => {
    render(<MemoryRouter initialEntries={['/catalogo']}><ClubHeader /></MemoryRouter>);
    expect(screen.getByRole('img', { name: `Escudo de ${CLUB.name}` })).toBeInTheDocument();
    expect(screen.getByText(CLUB.name)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Categorías' })).toBeInTheDocument();
  });
});
