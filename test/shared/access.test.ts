import { describe, expect, it } from 'vitest';
import { areasFor, canUse, homeFor, isEasyPin } from '../../src/shared/access';

describe('isEasyPin', () => {
  it.each(['0000', '1111', '1234', '4321', '6789', '9876', '1990', '2026', '12a4', '123'])('%s es fácil', (p) => expect(isEasyPin(p)).toBe(true));
  it.each(['4829', '7351', '1357', '0812'])('%s no es fácil', (p) => expect(isEasyPin(p)).toBe(false));
});

describe('canUse', () => {
  it('super usuario puede todo', () => {
    expect(canUse('admin', 'DELETE', '/cualquier/cosa')).toBe(true);
  });
  it('directorio solo mira', () => {
    expect(canUse('directorio', 'GET', '/players/x')).toBe(true);
    expect(canUse('directorio', 'GET', '/caja/summary')).toBe(true);
    expect(canUse('directorio', 'PUT', '/players/x')).toBe(false);
    expect(canUse('directorio', 'POST', '/players/x/payments')).toBe(false);
    expect(canUse('directorio', 'GET', '/users')).toBe(false);
  });
  it('contador: Finanzas sí, editar fichas no', () => {
    expect(canUse('contador', 'POST', '/players/x/payments')).toBe(true);
    expect(canUse('contador', 'POST', '/caja/expenses')).toBe(true);
    expect(canUse('contador', 'GET', '/players')).toBe(true);
    expect(canUse('contador', 'PUT', '/players/x')).toBe(false);
    expect(canUse('contador', 'GET', '/matches/x')).toBe(false);
    expect(canUse('contador', 'GET', '/files/documents/a/b')).toBe(false);
  });
  it('secretario: fichas y partidos, sin pagos ni caja ni liga', () => {
    expect(canUse('secretario', 'PUT', '/players/x')).toBe(true);
    expect(canUse('secretario', 'GET', '/players/x/fees')).toBe(true);
    expect(canUse('secretario', 'POST', '/players/x/payments')).toBe(false);
    expect(canUse('secretario', 'GET', '/caja/summary')).toBe(false);
    expect(canUse('secretario', 'PUT', '/matches/x/sheet')).toBe(true);
    expect(canUse('secretario', 'PUT', '/league/settings')).toBe(false);
    expect(canUse('secretario', 'PUT', '/matches/x/plan')).toBe(false);
  });
  it('DT y PF: solo Entrenador; el PF no planifica', () => {
    expect(canUse('dt', 'GET', '/players')).toBe(false);
    expect(canUse('dt', 'GET', '/players/x/fees')).toBe(false);
    expect(canUse('dt', 'GET', '/coach/squad')).toBe(true);
    expect(canUse('dt', 'PUT', '/matches/x/plan')).toBe(true);
    expect(canUse('pf', 'PUT', '/matches/x/plan')).toBe(false);
    expect(canUse('pf', 'GET', '/matches/x/plan')).toBe(true);
    expect(canUse('dt', 'PUT', '/matches/x')).toBe(false);
    expect(canUse('dt', 'GET', '/files/caja/a')).toBe(false);
  });
  it('jugador: su perfil y estadísticas del club', () => {
    expect(canUse('jugador', 'GET', '/me')).toBe(true);
    expect(canUse('jugador', 'GET', '/matches')).toBe(true);
    expect(canUse('jugador', 'GET', '/matches/stats')).toBe(true);
    expect(canUse('jugador', 'GET', '/league')).toBe(true);
    expect(canUse('jugador', 'GET', '/matches/x')).toBe(false);
    expect(canUse('jugador', 'GET', '/players/x')).toBe(false);
    expect(canUse('jugador', 'GET', '/coach/squad')).toBe(false);
  });
  it('ruta desconocida → no', () => {
    expect(canUse('secretario', 'GET', '/otra')).toBe(false);
  });
});

describe('inicio y menú', () => {
  it('cada perfil entra a su página', () => {
    expect(homeFor('dt')).toBe('/deportivo/entrenador');
    expect(homeFor('jugador')).toBe('/club');
    expect(homeFor('contador')).toBe('/');
    expect(homeFor('admin')).toBe('/');
    expect(homeFor('directorio')).toBe('/');
    expect(areasFor('secretario')).toEqual(['Administración', 'Deportivo']);
    expect(areasFor('pf')).toEqual([]);
  });
});
