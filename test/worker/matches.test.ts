import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { listMatches, loadMatchDetail } from '../../src/worker/db/matches';
import { api, countQueries, createPlayer } from './helpers';

const S = 'season-2027';
const CAT = 'cat-super-senior';
let gk = '', owes = '', hurt = '', plain = '', baja = '', support = '';

const enroll = (id: string, cat: string) =>
  api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: cat, role: 'principal' }] } });
const newMatch = async (over: Record<string, unknown> = {}) => {
  const r = await api('/api/matches', { method: 'POST', json: { categoryId: CAT, date: '2026-12-12', rival: 'Judiciales', presentationTime: '08:45', kickoffTime: '09:30', field: '3', phrase: 'Vamos', ...over } });
  expect(r.status).toBe(201);
  return r.data.id as string;
};
const sheet = (id: string, players: unknown[], goalsFor = 1, goalsAgainst = 0) =>
  api(`/api/matches/${id}/sheet`, { method: 'PUT', json: { goalsFor, goalsAgainst, players } });

beforeAll(async () => {
  await api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, rates: [{ categoryId: CAT, monthlyAmount: 10000 }] } });
  const p = (first: string, last: string, over: Record<string, unknown> = {}) => createPlayer({ firstNames: first, lastNames: last, birthDate: '1980-05-05', ...over });
  gk = await p('Manuel', 'Barraza', { primaryPosition: 'AR', secondaryPositions: [], nickname: 'Manu' });
  owes = await p('José', 'Cheo');
  hurt = await p('Fabián', 'Pérez');
  plain = await p('Gonzalo', 'Rojas');
  baja = await p('Ido', 'Sefue');
  support = await p('Jaime', 'Dorado', { birthDate: '1970-01-01' });
  for (const id of [gk, owes, hurt, plain, baja]) await enroll(id, CAT);
  await enroll(support, 'cat-dorados');
  // todos pagan el año salvo "owes"
  for (const id of [gk, hurt, plain, baja, support]) {
    await api(`/api/players/${id}/payments`, { method: 'POST', json: { seasonId: S, months: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], paidOn: '2026-03-03', amount: 100000, method: 'transferencia' } });
  }
  await api(`/api/players/${hurt}/status`, { method: 'POST', json: { status: 'lesionado', date: '2026-12-01' } });
  await api(`/api/players/${baja}/status`, { method: 'POST', json: { status: 'baja', date: '2026-12-01', leaveReason: 'retiro' } });
});

describe('partidos', () => {
  it('crea el partido con los inscritos activos y calcula avisos', async () => {
    const id = await newMatch();
    const r = await api(`/api/matches/${id}`);
    expect(r.status).toBe(200);
    expect(r.data.match).toMatchObject({ rival: 'Judiciales', categoryName: 'Súper Senior', played: false, presentationTime: '08:45' });
    const by = (pid: string) => r.data.rows.find((x: any) => x.playerId === pid);
    expect(r.data.rows.map((x: any) => x.playerId).sort()).toEqual([gk, owes, hurt, plain].sort());
    expect(by(gk)).toMatchObject({ name: 'Manu', goalkeeper: true, position: 'AR', positionName: 'Arquero', status: 'por_confirmar', kind: 'plantel' });
    expect(by(owes)).toMatchObject({ name: 'José C.', owes: true, position: 'DC' });
    expect(by(hurt)).toMatchObject({ injured: true, owes: false });
  });

  it('cambia estado, agrega y quita apoyo', async () => {
    const id = await newMatch();
    expect((await api(`/api/matches/${id}/players/${plain}`, { method: 'PUT', json: { status: 'va' } })).status).toBe(200);
    expect((await api(`/api/matches/${id}/players/${plain}`, { method: 'PUT', json: { status: 'quizas' } })).status).toBe(400);
    expect((await api(`/api/matches/${id}/support`, { method: 'POST', json: { playerId: support, note: 'Por si faltan' } })).status).toBe(201);
    expect((await api(`/api/matches/${id}/support`, { method: 'POST', json: { playerId: support } })).status).toBe(409);
    const d = (await api(`/api/matches/${id}`)).data;
    expect(d.rows.find((x: any) => x.playerId === plain).status).toBe('va');
    expect(d.rows.find((x: any) => x.playerId === support)).toMatchObject({ kind: 'apoyo', categoryName: 'Dorados', note: 'Por si faltan' });
    expect((await api(`/api/matches/${id}/players/${plain}`, { method: 'DELETE' })).status).toBe(400);
    expect((await api(`/api/matches/${id}/players/${support}`, { method: 'DELETE' })).status).toBe(200);
  });

  it('el jugador confirma si va; se cierra jugado o bloqueado', async () => {
    const id = await newMatch({ date: '2026-12-20' });
    const me = { as: { role: 'jugador', categories: [CAT], player: plain } };
    let r = await api(`/api/matches/${id}/yo`, me);
    expect(r.data).toMatchObject({ status: 'por_confirmar', open: true });
    expect((await api(`/api/matches/${id}/yo`, { ...me, method: 'PUT', json: { status: 'va' } })).status).toBe(200);
    expect((await api(`/api/matches/${id}/yo`, { ...me, method: 'PUT', json: { status: 'lesionado' } })).status).toBe(400);
    r = await api(`/api/matches/${id}`);
    expect(r.data.rows.find((x: any) => x.playerId === plain).status).toBe('va');
    const hurtMe = { as: { role: 'jugador', categories: [CAT], player: hurt } };
    expect((await api(`/api/matches/${id}/yo`, hurtMe)).data.open).toBe(false);
    expect((await api(`/api/matches/${id}/yo`, { ...me, today: '2026-12-21' })).data.open).toBe(false);
    expect((await api(`/api/matches/${id}/yo`, { ...me, today: '2026-12-21', method: 'PUT', json: { status: 'no_va' } })).status).toBe(400);
    const otro = { as: { role: 'jugador', categories: [CAT], player: support } };
    expect((await api(`/api/matches/${id}/yo`, otro)).status).toBe(404);
    expect((await api(`/api/matches/${id}/yo`, { as: { role: 'dt', categories: [CAT] } })).status).toBe(403);
  });

  it('guarda la planilla: resultado, asistencia, goles y tarjetas', async () => {
    const id = await newMatch({ date: '2026-11-01' });
    const other = await createPlayer({ firstNames: 'Nuevo', lastNames: 'Llegado', birthDate: '1980-01-01' });
    const r = await sheet(id, [{ playerId: gk, goals: 0, yellow: 0, red: false, redGames: null }, { playerId: plain, goals: 2, yellow: 1, red: false, redGames: null }, { playerId: other, goals: 0, yellow: 0, red: false, redGames: null }], 3, 1);
    expect(r.status).toBe(200);
    const d = (await api(`/api/matches/${id}`)).data;
    expect(d.match).toMatchObject({ played: true, goalsFor: 3, goalsAgainst: 1 });
    const att = d.rows.filter((x: any) => x.attended).map((x: any) => x.playerId).sort();
    expect(att).toEqual([gk, plain, other].sort());
    expect(d.rows.find((x: any) => x.playerId === plain)).toMatchObject({ goals: 2, yellow: 1, yellowsAfter: 1 });
    expect(d.rows.find((x: any) => x.playerId === other).kind).toBe('apoyo');
    const list = (await api(`/api/matches?categoryId=${CAT}`)).data.items;
    expect(list.find((m: any) => m.id === id)).toMatchObject({ played: true, goalsFor: 3, attended: 3 });
  });

  it('el jugador ve lo suyo en la lista y el resumen, nunca las tarjetas de otros', async () => {
    const id = await newMatch({ date: '2026-11-02' });
    const me = { as: { role: 'jugador', categories: [CAT], player: plain } };
    expect((await api(`/api/matches/${id}/resumen`, me)).status).toBe(404);
    await sheet(id, [{ playerId: gk, goals: 0, yellow: 1, red: false, redGames: null }, { playerId: plain, goals: 2, yellow: 0, red: false, redGames: null }], 2, 1);
    const item = (await api(`/api/matches?categoryId=${CAT}`, me)).data.items.find((m: any) => m.id === id);
    expect(item).toMatchObject({ presentationTime: '08:45', mine: { attended: true, goals: 2, blocked: false } });
    expect((await api(`/api/matches?categoryId=${CAT}`)).data.items[0].mine).toBeUndefined();
    const r = await api(`/api/matches/${id}/resumen`, me);
    expect(r.data).toMatchObject({ match: { goalsFor: 2, goalsAgainst: 1 }, mine: { attended: true, goals: 2, yellow: 0, red: false } });
    expect(r.data.scorers).toEqual([{ playerId: plain, name: expect.any(String), goals: 2 }]);
    expect(JSON.stringify(r.data)).not.toContain(gk);
    // Otra categoría y sin haber estado en el partido: no.
    expect((await api(`/api/matches/${id}/resumen`, { as: { role: 'jugador', categories: ['cat-dorados'], player: support } })).status).toBe(403);
    expect((await api(`/api/matches/${id}/resumen`, { as: { role: 'dt', categories: [CAT] } })).status).toBe(403);
  });

  it('quien va de apoyo a otra categoría ve ese partido y puede confirmar', async () => {
    const id = await newMatch({ date: '2026-12-21' });
    const other = await newMatch({ date: '2026-12-22' });
    await api(`/api/matches/${id}/support`, { method: 'POST', json: { playerId: support } });
    const me = { as: { role: 'jugador', categories: ['cat-dorados'], player: support } };
    const items = (await api('/api/matches/apoyo', me)).data.items;
    expect(items.map((m: any) => m.id)).toContain(id);
    expect(items.map((m: any) => m.id)).not.toContain(other);
    expect(items.find((m: any) => m.id === id)).toMatchObject({ categoryName: 'Súper Senior', mine: { status: 'por_confirmar' } });
    expect((await api(`/api/matches/${id}/yo`, { ...me, method: 'PUT', json: { status: 'va' } })).status).toBe(200);
    // El inscrito en la categoría lo ve en su lista normal, no como apoyo.
    expect((await api('/api/matches/apoyo', { as: { role: 'jugador', categories: [CAT], player: plain } })).data.items.map((m: any) => m.id)).not.toContain(id);
    expect((await api('/api/matches/apoyo', { as: { role: 'dt', categories: [CAT] } })).status).toBe(403);
  });

  it('3 amarillas suspenden el partido siguiente; roja sin fechas espera fallo', async () => {
    const cat = 'cat-diamante';
    const a = await createPlayer({ firstNames: 'Ama', lastNames: 'Rilla', birthDate: '1970-01-01' });
    const b = await createPlayer({ firstNames: 'Ro', lastNames: 'Ja', birthDate: '1970-01-01' });
    await enroll(a, cat); await enroll(b, cat);
    const y = (pid: string) => ({ playerId: pid, goals: 0, yellow: 1, red: false, redGames: null });
    const ids: string[] = [];
    for (const [i, date] of ['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29'].entries()) {
      ids.push(await newMatch({ categoryId: cat, date }));
      if (i < 3) await sheet(ids[i], [y(a), { playerId: b, goals: 0, yellow: 0, red: i === 2, redGames: null }]);
      if (i === 3) await sheet(ids[i], []);
    }
    const susp = async (mid: string, pid: string) => (await api(`/api/matches/${mid}`)).data.rows.find((x: any) => x.playerId === pid).suspended;
    expect(await susp(ids[2], a)).toBe(false);
    expect(await susp(ids[3], a)).toBe(true);
    expect(await susp(ids[4], a)).toBe(false);
    expect(await susp(ids[4], b)).toBe(true);
    const st = (await api(`/api/players/${a}/sports`)).data;
    expect(st).toMatchObject({ played: 3, total: 4, yellow: 3, goals: 0, suspended: false, suspension: null });
    const left = async () => (await api(`/api/players/${b}/sports`)).data.suspension;
    expect(await left()).toEqual({ kind: 'fallo' });
    // La liga fija 3 fechas: ya se cumplió una (22/10); con otro partido jugado queda 1.
    await sheet(ids[2], [y(a), { playerId: b, goals: 0, yellow: 0, red: true, redGames: 3 }]);
    expect(await left()).toEqual({ kind: 'fechas', games: 2 });
    await sheet(ids[4], []);
    expect(await left()).toEqual({ kind: 'fechas', games: 1 });
  });

  it('sube y descarga fotos de la planilla', async () => {
    const id = await newMatch();
    const f = new FormData();
    f.set('file', new File([new Uint8Array([255, 216, 255, 0])], 'planilla.jpg', { type: 'image/jpeg' }));
    const r = await api(`/api/matches/${id}/photos`, { method: 'POST', body: f });
    expect(r.status).toBe(201);
    expect(r.data.url).toMatch(new RegExp(`^/api/files/planillas/${id}/`));
    expect((await api(r.data.url)).status).toBe(200);
    expect((await api(`/api/matches/${id}`)).data.photos).toHaveLength(1);
    expect((await api(`/api/match-photos/${r.data.id}`, { method: 'DELETE' })).status).toBe(200);
    expect(await env.FILES!.get(r.data.url.replace('/api/files/', ''))).toBeNull();
  });

  it('valida el partido', async () => {
    expect((await api('/api/matches', { method: 'POST', json: { categoryId: CAT, date: '2026-12-12', rival: '  ' } })).status).toBe(400);
    expect((await api('/api/matches', { method: 'POST', json: { categoryId: 'nope', date: '2026-12-12', rival: 'X' } })).status).toBe(404);
    expect((await api('/api/matches/nope')).status).toBe(404);
  });
});

describe('rendimiento y liga', () => {
  it('resume equipo y jugadores con lo de la planilla', async () => {
    const cat = 'cat-dorados';
    const a = await createPlayer({ firstNames: 'Gonzalo Andrés', lastNames: 'Núñez Soto', birthDate: '1970-01-01' });
    const b = await createPlayer({ firstNames: 'Pedro', lastNames: 'Herrera', birthDate: '1970-01-01' });
    await enroll(a, cat); await enroll(b, cat);
    const line = (pid: string, goals: number, yellow = 0) => ({ playerId: pid, goals, yellow, red: false, redGames: null });
    const m1 = await newMatch({ categoryId: cat, date: '2026-09-01' });
    const m2 = await newMatch({ categoryId: cat, date: '2026-09-08' });
    const m3 = await newMatch({ categoryId: cat, date: '2026-09-15' });
    await newMatch({ categoryId: cat, date: '2026-12-20' });
    await sheet(m1, [line(a, 2), line(b, 0, 1)], 2, 0);
    await sheet(m2, [line(a, 1)], 1, 1);
    await sheet(m3, [line(a, 0)], 0, 1);
    const r = await api(`/api/matches/stats?categoryId=${cat}`);
    expect(r.status).toBe(200);
    expect(r.data.team).toEqual({ played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 3, goalsAgainst: 2, performance: 44, cleanSheets: 1, last5: ['G', 'E', 'P'], avgPlayers: 1 });
    const by = (pid: string) => r.data.players.find((x: any) => x.playerId === pid);
    expect(by(a)).toEqual({ playerId: a, name: 'G. Núñez', goals: 3, attended: 3, yellow: 0, red: 0 });
    expect(by(b)).toMatchObject({ name: 'P. Herrera', goals: 0, attended: 1, yellow: 1 });
    expect((await api('/api/matches/stats')).status).toBe(400);
  });

  it('la tabla de la liga solo se lee si la categoría tiene su página', async () => {
    const r = await api('/api/league?categoryId=cat-diamante');
    expect(r.status).toBe(200);
    expect(r.data).toEqual({ configured: false });
    expect((await api('/api/league?categoryId=nope')).status).toBe(404);
    expect((await api('/api/league')).status).toBe(400);
  });
});

describe('planilla sin R2', () => {
  it('fotos 503, el partido sigue funcionando', async () => {
    const worker = (await import('../../src/worker/index')).default as any;
    const noR2 = { ...env, FILES: undefined, DEV_AUTH_BYPASS: env.DEV_AUTH_BYPASS };
    const id = await newMatch();
    const r = await worker.fetch(new Request(`http://x/api/matches/${id}/photos`, { method: 'POST', body: new FormData() }), noR2);
    expect(r.status).toBe(503);
    expect((await worker.fetch(new Request(`http://x/api/matches/${id}`), noR2)).status).toBe(200);
  });
});

describe('lista de partidos', () => {
  it('no hace más consultas al sumar partidos y calza con el detalle', async () => {
    const measure = async () => {
      const q = countQueries(env.DB);
      const items = await listMatches({ ...env, DB: q.db } as any, '2026-12-07', CAT);
      return { items, count: q.count() };
    };
    await newMatch({ date: '2027-01-02' });
    const before = await measure();
    for (let i = 3; i < 23; i++) await newMatch({ date: `2027-01-${String(i).padStart(2, '0')}` });
    const after = await measure();
    expect(after.items.length).toBe(before.items.length + 20);
    expect(after.count).toBe(before.count);
    expect(after.count).toBeLessThan(25);
    for (const m of after.items) {
      const d = (await loadMatchDetail(env as any, '2026-12-07', m.id))!;
      expect(m.attended).toBe(d.rows.filter((r) => r.attended).length);
      expect(m.counts.va + m.counts.no_va + m.counts.por_confirmar + m.counts.fuera).toBe(d.rows.length);
    }
  });
});
