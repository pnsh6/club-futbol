import { describe, expect, it } from 'vitest';
import { LEGEND, cadaPartidos, coachBoard, countMarks, groupIsShort, positionGroup, type CoachRow, dtMessage, effectiveMark, orderRows, suspensionAfter, suspensionLeft, type CallRow, type MatchInfo } from '../../src/shared/matches';

const row = (name: string, over: Partial<CallRow> = {}): CallRow => ({
  playerId: name, name, categoryName: 'Super Senior', kind: 'plantel', status: 'por_confirmar', note: null,
  goalkeeper: false, injured: false, owes: false, suspended: false, blocked: false, ...over,
});
const info: MatchInfo = { date: '2026-12-12', rival: 'Judiciales', presentationTime: '08:45', kickoffTime: '09:30', field: '3', phrase: 'PARTIDO MÁS IMPORTANTE DEL AÑO MUCHACHOS!!!!' };

describe('dtMessage', () => {
  const rows = [
    row('Danilo', { status: 'no_va' }),
    row('Manu Barraza', { goalkeeper: true, status: 'va' }),
    row('Cheo', { owes: true }),
    row('Fabián P.', { injured: true, status: 'va' }),
    row('Cristian', { status: 'trabajo' }),
    row('Roberto', { kind: 'apoyo', categoryName: 'Dorados', status: 'no_va' }),
    row('Jaime', { kind: 'apoyo', categoryName: 'Dorados', status: 'va', note: 'Por si faltan' }),
  ];
  const msg = dtMessage(info, rows);
  const lines = msg.split('\n');

  it('encabezado con el formato de Fran', () => {
    expect(lines.slice(0, 5)).toEqual([
      '📆Sábado 12/12',
      '🔜Presentación: 8:45 hrs | Partido: 9:30 hrs',
      '🆚 JUDICIALES',
      '🏟️Cancha N° 3',
      'PARTIDO MÁS IMPORTANTE DEL AÑO MUCHACHOS!!!!',
    ]);
  });
  it('lista numerada, arqueros primero, con marcas', () => {
    expect(msg).toContain('\n\n1. Manu Barraza 🥅 ✅\n2. Cheo 🔜\n3. Cristian ⚒️\n4. Danilo ❌\n5. Fabián P. ♿\n');
  });
  it('bloque de apoyo y leyenda al final', () => {
    expect(msg).toContain('\n\nApoyo dorados:\n1. Jaime ✅ (Por si faltan)\n2. Roberto ❌\n');
    expect(msg.endsWith(`\n\n${LEGEND}`)).toBe(true);
    expect(LEGEND).toBe('Voy partido ✅\nNo voy ❌\nPor confirmar 🔜\nLesionado ♿\nTrabajo ⚒️\nSuspendido 🟥');
  });
  it('omite líneas vacías y bloques sin jugadores', () => {
    const m = dtMessage({ ...info, presentationTime: null, field: null, phrase: null }, [row('Ana', { status: 'va' })]);
    expect(m.split('\n').slice(0, 4)).toEqual(['📆Sábado 12/12', '🔜Partido: 9:30 hrs', '🆚 JUDICIALES', '']);
    expect(m).not.toContain('Apoyo');
    expect(m).not.toContain('undefined');
    expect(m).not.toContain('null');
  });
  it('un bloque de apoyo por categoría', () => {
    const m = dtMessage(info, [row('A', { kind: 'apoyo', categoryName: 'Dorados' }), row('B', { kind: 'apoyo', categoryName: 'Senior' })]);
    expect(m).toContain('Apoyo dorados:\n1. A 🔜');
    expect(m).toContain('Apoyo senior:\n1. B 🔜');
  });
});

describe('effectiveMark y countMarks', () => {
  it('lesionado y suspendido mandan sobre el estado', () => {
    expect(effectiveMark(row('a', { injured: true, status: 'va' }))).toBe('♿');
    expect(effectiveMark(row('a', { suspended: true, status: 'va' }))).toBe('🟥');
    expect(effectiveMark(row('a', { status: 'trabajo' }))).toBe('⚒️');
  });
  it('no cuenta como "va" a lesionados ni suspendidos', () => {
    expect(countMarks([row('a', { status: 'va' }), row('b', { status: 'va', injured: true }), row('c', { status: 'va', suspended: true }), row('d', { status: 'trabajo' }), row('e')]))
      .toEqual({ va: 1, no_va: 1, por_confirmar: 1, fuera: 2 });
  });
  it('orderRows pone arqueros primero y ordena por nombre', () => {
    expect(orderRows([row('Zoe'), row('Ángel'), row('Iván', { goalkeeper: true })]).map((r) => r.name)).toEqual(['Iván', 'Ángel', 'Zoe']);
  });
});

describe('suspensionAfter', () => {
  const y = (n = 1) => ({ yellow: n, red: false, redGames: null });
  const none = { yellow: 0, red: false, redGames: null };
  it('3 amarillas = 1 partido, y el contador vuelve a 0', () => {
    expect(suspensionAfter([y(), y()])).toEqual({ pendingGames: 0, awaitingRuling: false, yellows: 2 });
    expect(suspensionAfter([y(), y(), y()])).toEqual({ pendingGames: 1, awaitingRuling: false, yellows: 0 });
    expect(suspensionAfter([y(), y(), y(), none])).toEqual({ pendingGames: 0, awaitingRuling: false, yellows: 0 });
  });
  it('roja con N fechas', () => {
    const red = { yellow: 0, red: true, redGames: 2 };
    expect(suspensionAfter([red]).pendingGames).toBe(2);
    expect(suspensionAfter([red, none]).pendingGames).toBe(1);
    expect(suspensionAfter([red, none, none]).pendingGames).toBe(0);
  });
  it('roja sin fechas = esperando fallo de la liga', () => {
    expect(suspensionAfter([{ yellow: 0, red: true, redGames: null }, none, none]).awaitingRuling).toBe(true);
  });
});

describe('teamStats', () => {
  it('cuenta resultados, rendimiento y últimos 5, ignorando partidos sin resultado', async () => {
    const { teamStats } = await import('../../src/shared/matches');
    const g = (f: number | null, a: number | null, n = 10) => ({ goalsFor: f, goalsAgainst: a, attended: n });
    const s = teamStats([g(1, 0), g(2, 2, 14), g(0, 3), g(null, null), g(3, 1), g(1, 1), g(0, 0, 12)]);
    expect(s).toEqual({ played: 6, won: 2, drawn: 3, lost: 1, goalsFor: 7, goalsAgainst: 7, performance: 50, cleanSheets: 2, last5: ['E', 'P', 'G', 'E', 'E'], avgPlayers: 11 });
    expect(teamStats([])).toMatchObject({ played: 0, performance: 0, last5: [] });
  });
});

describe('vista del entrenador', () => {
  const c = (name: string, position: string | null, over: Partial<CoachRow> = {}): CoachRow => ({ ...row(name), position, yellowsAfter: 0, ...over });
  it('positionGroup por código y por nombre', () => {
    expect(positionGroup('AR')).toBe('arqueros');
    expect(positionGroup('LD')).toBe('defensas');
    expect(positionGroup('VO')).toBe('volantes');
    expect(positionGroup('DC')).toBe('delanteros');
    expect(positionGroup('X1', 'Carrilero lateral')).toBe('defensas');
    expect(positionGroup(null)).toBe('sin');
  });
  it('mensaje al DT no muestra cuotas', () => {
    expect(dtMessage(info, [row('Cheo', { owes: true })])).not.toContain('💰');
  });
  it('agrupa disponibles por posición y saca lesionados y suspendidos', () => {
    const b = coachBoard([
      c('Leiva', 'AR'), c('Barraza', 'AR', { status: 'va' }), c('Fuentes', 'AR', { status: 'no_va' }),
      c('Vega', 'DFC', { status: 'va', suspended: true }), c('Rojas', 'LI', { status: 'va' }),
      c('Ramírez', 'VC', { injured: true }), c('Soto', 'DC', { status: 'trabajo' }), c('Núñez', 'DC', { status: 'va' }),
    ]);
    expect(b.groups.map((g) => [g.group, g.going, g.rows.map((r) => r.name)])).toEqual([
      ['arqueros', 1, ['Barraza', 'Leiva', 'Fuentes']],
      ['defensas', 1, ['Rojas']],
      ['delanteros', 1, ['Núñez', 'Soto']],
    ]);
    expect(b.out.map((r) => r.name)).toEqual(['Ramírez', 'Vega']);
    expect(groupIsShort(b.groups[0])).toBe(true);
    expect(groupIsShort(b.groups[1])).toBe(false);
    expect(groupIsShort(b.groups[2])).toBe(false);
  });
});

describe('cadaPartidos', () => {
  it('dice cada cuántos partidos, o cuántos por partido', () => {
    expect(cadaPartidos(3, 8)).toBe('1 cada 2,7 partidos');
    expect(cadaPartidos(2, 8)).toBe('1 cada 4 partidos');
    expect(cadaPartidos(10, 8)).toBe('1,3 por partido');
    expect(cadaPartidos(8, 8)).toBe('1 por partido');
    expect(cadaPartidos(0, 8)).toBeNull();
    expect(cadaPartidos(2, 0)).toBeNull();
  });
});

describe('suspensionLeft', () => {
  const sheet = (pendingGames: number, awaitingRuling = false) => ({ pendingGames, awaitingRuling, yellows: 0 });
  it('planilla y liga no se suman; vale la mayor', () => {
    expect(suspensionLeft(sheet(0), 0)).toBeNull();
    expect(suspensionLeft(sheet(2), 3)).toEqual({ kind: 'fechas', games: 3 });
    expect(suspensionLeft(sheet(1), 0)).toEqual({ kind: 'fechas', games: 1 });
  });
  it('espera el fallo hasta que la liga publica las fechas', () => {
    expect(suspensionLeft(sheet(0, true), 0)).toEqual({ kind: 'fallo' });
    expect(suspensionLeft(sheet(0, true), 4)).toEqual({ kind: 'fechas', games: 4 });
  });
  it('expulsado de la liga', () => {
    expect(suspensionLeft(sheet(0), Infinity)).toEqual({ kind: 'expulsado' });
    expect(suspensionLeft(sheet(898), 0)).toEqual({ kind: 'expulsado' });
  });
});
