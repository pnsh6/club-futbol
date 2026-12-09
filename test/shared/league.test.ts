import { describe, expect, it } from 'vitest';
import { crestFor, groupLabel, parseLeague, teamKey, teamLabel } from '../../src/shared/league';
import { FULL, HTML, U } from '../fixtures/league-html';

describe('parseLeague', () => {
  it('lee cada grupo de la tabla con sus equipos, números, escudo y últimos resultados', () => {
    const d = parseLeague(HTML);
    expect(d.groups.map((g) => g.name)).toEqual(['FINAL DEL AÑO SSR A', 'DECENSOS PARTIDOS IDA']);
    expect(d.groups[0].rows[0]).toEqual({ pos: 1, team: 'ATL STGO NORTE SSR', crest: `${U}ATLSTGONORTEPNG-1.png`, pts: 3, pj: 2, pg: 1, pe: 0, pp: 1, gf: 4, gc: 2, dg: 2, form: ['G', 'P'] });
    const [a, j] = d.groups[1].rows;
    expect(a).toMatchObject({ pos: 1, team: 'AGUILAS SSR', pts: 1, pj: 1, pe: 1, gf: 3, gc: 3, dg: 0, form: ['E'] });
    expect(j.crest).toBe(`${U}JUDICIALESPNG-2-150x150.png`);
  });
  it('junta los escudos de todos los equipos por nombre, ignorando el marcador vacío', () => {
    const d = parseLeague(HTML);
    expect(d.crests['AGUILAS SSR']).toBe(`${U}AGUILASPNG-1.png`);
    expect(d.crests['OTRO SSR']).toBe(`${U}OTRO.png`);
    expect(Object.values(d.crests).some((u) => u.startsWith('data:'))).toBe(false);
  });
  it('sin tabla devuelve grupos vacíos', () => {
    expect(parseLeague('<html></html>')).toEqual({ groups: [], crests: {} });
  });
});

describe('nombres de equipos', () => {
  it('compara sin tildes ni sufijo de serie', () => {
    expect(teamKey('AGUILAS SSR')).toBe(teamKey('Águilas'));
    expect(teamLabel('ATL STGO NORTE SSR')).toBe('Atl Stgo Norte');
    expect(groupLabel('DECENSOS PARTIDOS IDA')).toBe('Decensos partidos ida');
  });
  it('encuentra el escudo del rival escrito a mano', () => {
    const c = { 'JUDICIALES SSR': 'j.png', 'REAL ESTOCOLMO SSR': 'r.png' };
    expect(crestFor(c, 'Judiciales')).toBe('j.png');
    expect(crestFor(c, 'Real Estocolmo')).toBe('r.png');
    expect(crestFor(c, 'Bomberos')).toBeNull();
    expect(crestFor(c, '')).toBeNull();
  });
});

import { matchLeagueName, parseFixture, parseLeagueFull } from '../../src/shared/league';

describe('parseLeagueFull', () => {
  it('lee el fixture con fecha, hora, cancha y resultado', () => {
    const f = parseFixture(FULL);
    expect(f).toHaveLength(4);
    expect(f[0]).toEqual({ key: 'liga-norte-ssr-a-judiciales-ssr-vs-aguilas-ssr', date: '2026-12-05', time: '09:50', home: 'JUDICIALES SSR', away: 'AGUILAS SSR', homeGoals: 3, awayGoals: 3, field: '2' });
    expect(f[2]).toMatchObject({ date: '2026-12-19', time: '10:50', home: 'AGUILAS SSR', away: 'JUDICIALES SSR', homeGoals: null, awayGoals: null, field: '7' });
    expect(f[3]).toMatchObject({ time: null, field: null });
  });
  it('lee goleadores, amarillas y expulsados con su castigo', () => {
    const d = parseLeagueFull(FULL);
    expect(d.groups).toHaveLength(2);
    expect(d.scorers).toContainEqual({ name: 'GONZALO NUÑEZ R', team: 'AGUILAS SSR', value: 4 });
    expect(d.yellows.map((y) => y.name)).toEqual(['EDUARDO MANZO R', 'FELIPE DÍAZ F']);
    expect(d.sanctions[0]).toEqual({ name: 'MARIO LAGOS V', team: 'AGUILAS SSR', games: 2, trRound: 13, returnRound: 16, state: 'EXPULSADO', reason: 'Expulsado en fecha 13: Doble amarilla.' });
  });
  it('página sin esas secciones: listas vacías', () => {
    expect(parseLeagueFull('<p>nada</p>')).toMatchObject({ fixture: [], scorers: [], yellows: [], sanctions: [] });
  });
});

describe('matchLeagueName', () => {
  const ps = [
    { id: 'a', firstNames: 'Eduardo', lastNames: 'Manzo Ruiz' },
    { id: 'b', firstNames: 'Gonzalo Andrés', lastNames: 'Núñez Reyes' },
    { id: 'c', firstNames: 'José', lastNames: 'Muñoz Lira' },
    { id: 'd', firstNames: 'José', lastNames: 'Muñoz Vera' },
  ];
  it('calza por primer nombre y primer apellido, sin tildes', () => {
    expect(matchLeagueName('EDUARDO MANZO R', ps)).toBe('a');
    expect(matchLeagueName('GONZALO NUÑEZ R', ps)).toBe('b');
  });
  it('desempata con la inicial del segundo apellido; si no puede, no adivina', () => {
    expect(matchLeagueName('JOSE MUÑOZ V', ps)).toBe('d');
    expect(matchLeagueName('JOSE MUÑOZ', ps)).toBeNull();
    expect(matchLeagueName('PEDRO PEREZ', ps)).toBeNull();
    expect(matchLeagueName('MANZO', ps)).toBeNull();
    expect(matchLeagueName('EDUARDO MANZO A', ps)).toBeNull(); // la inicial no calza con Ruiz
    expect(matchLeagueName('EDUARDO MANZO', ps)).toBe('a');
  });
});
