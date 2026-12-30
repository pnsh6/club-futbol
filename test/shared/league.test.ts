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

import { LNF, LNF_EMPTY, UP } from '../fixtures/league-html-lnf';

describe('diseño nuevo de liganorte.cl (diciembre de 2026)', () => {
  it('lee la tabla por grupo, con escudo y últimos resultados', () => {
    const d = parseLeague(LNF);
    expect(d.groups.map((g) => [g.name, g.rows.length])).toEqual([['COPA ORO', 2], ['COPA PLATA', 1]]);
    expect(d.groups[0].rows[0]).toEqual({ pos: 1, team: 'AGUILAS D', crest: `${UP}AGUILASPNG-1.png`, pts: 3, pj: 1, pg: 1, pe: 0, pp: 0, gf: 3, gc: 1, dg: 2, form: ['G', 'E', 'P'] });
    expect(d.groups[0].rows[1].dg).toBe(-2);
    expect(d.groups[1].rows[0]).toMatchObject({ team: "GUGA'S D", crest: null });
    expect(d.crests).toEqual({ 'AGUILAS D': `${UP}AGUILASPNG-1.png`, 'JUDICIALES D': `${UP}JUDICIALES.png` });
  });
  it('junta resultados y fixture sin repetir partidos y salta los que no tienen día', () => {
    expect(parseFixture(LNF)).toEqual([
      { key: 'lnf-10-judiciales-d-vs-aguilas-d', date: '2027-03-20', time: '08:30', home: 'JUDICIALES D', away: 'AGUILAS D', homeGoals: 1, awayGoals: 3, field: '5' },
      { key: 'lnf-10-aguilas-d-vs-gugas-d', date: '2027-03-27', time: '09:50', home: 'AGUILAS D', away: "GUGA'S D", homeGoals: null, awayGoals: null, field: '8' },
    ]);
  });
  it('lee goles, amarillas y castigos, sin repetir los de la lista de expulsados', () => {
    const d = parseLeagueFull(LNF);
    expect(d.scorers).toEqual([{ name: 'JUAN PÉREZ R', team: 'AGUILAS D', value: 2 }, { name: 'LUIS ROJAS M', team: 'JUDICIALES D', value: 1 }]);
    expect(d.yellows).toEqual([{ name: 'JUAN PÉREZ R', team: 'AGUILAS D', value: 1 }]);
    expect(d.sanctions).toEqual([
      { name: 'PEDRO SOTO V', team: 'AGUILAS D', games: 2, trRound: 1, returnRound: 4, state: 'EXPULSADO', reason: 'Doble amonestacion' },
      { name: 'Mario Vega', team: 'JUDICIALES D', games: 900, trRound: null, returnRound: null, state: 'EXPULSADO', reason: 'Conducta violenta' },
      { name: 'Raúl Díaz', team: 'AGUILAS D', games: 2, trRound: null, returnRound: 3, state: 'EXPULSADO', reason: 'Juego brusco' },
      { name: 'Iván Mora', team: 'AGUILAS D', games: 900, trRound: null, returnRound: null, state: 'EXPULSADO', reason: 'Conducta violenta' },
    ]);
  });
  it('antes de empezar la temporada: tabla en cero y listas vacías', () => {
    const d = parseLeagueFull(LNF_EMPTY);
    expect(d.groups[0].rows.map((r) => r.team)).toEqual(['AGUILAS D', 'JUDICIALES D']);
    expect(d).toMatchObject({ fixture: [], scorers: [], yellows: [], sanctions: [] });
  });
  it('quita la D de Dorados al mostrar y comparar', () => {
    expect(teamLabel('JUDICIALES D')).toBe('Judiciales');
    expect(teamKey('AGUILAS D')).toBe(teamKey('Águilas'));
  });
});
