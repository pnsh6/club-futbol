import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import type { LeagueFull } from '../../src/shared/league';
import { applyLeague, syncLeague } from '../../src/worker/league-sync';
import { FULL } from '../fixtures/league-html';
import { LNF, LNF_EMPTY } from '../fixtures/league-html-lnf';
import { api, countQueries, createPlayer } from './helpers';

const S = 'season-2027';
const CAT = 'cat-super-senior';
const TODAY = '2026-12-09';
const html = async () => FULL;
let manzo = '', nunez = '', lagos = '', manual = '', played = '';

const enroll = (id: string, cat = CAT) => api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: cat, role: 'principal' }] } });

beforeAll(async () => {
  manzo = await createPlayer({ firstNames: 'Eduardo', lastNames: 'Manzo Ruiz', birthDate: '1980-01-01' });
  nunez = await createPlayer({ firstNames: 'Gonzalo', lastNames: 'Núñez Reyes', birthDate: '1980-01-01' });
  lagos = await createPlayer({ firstNames: 'Mario', lastNames: 'Lagos Vidal', birthDate: '1980-01-01' });
  for (const id of [manzo, nunez, lagos]) await enroll(id);
  played = (await api('/api/matches', { method: 'POST', json: { categoryId: CAT, date: '2026-12-05', rival: 'Judiciales' } })).data.id;
  await api(`/api/matches/${played}/sheet`, { method: 'PUT', json: { goalsFor: 3, goalsAgainst: 3, players: [
    { playerId: manzo, goals: 0, yellow: 1, red: false, redGames: null }, { playerId: lagos, goals: 0, yellow: 0, red: true, redGames: null }] } });
  manual = (await api('/api/matches', { method: 'POST', json: { categoryId: CAT, date: '2026-12-12', rival: 'Judiciales' } })).data.id;
});

describe('lectura de la liga', () => {
  it('vincula los partidos hechos a mano, completa hora y cancha y no cambia la fecha', async () => {
    const [run] = await syncLeague(env, TODAY, html);
    expect(run).toMatchObject({ categoryId: CAT, ok: true, created: 0, linked: 2, results: 0, names: 3, sanctions: 1 });
    const m = (await api(`/api/matches/${manual}`)).data.match;
    expect(m).toMatchObject({ date: '2026-12-12', kickoffTime: '10:50', presentationTime: '10:05', field: '7', played: false });
    expect((await api(`/api/matches/${played}`)).data.match).toMatchObject({ goalsFor: 3, goalsAgainst: 3 });
  });

  it('vincula los nombres de la liga, anota las fechas de la roja y suspende al castigado', async () => {
    const st = (await api('/api/league/settings')).data;
    const by = (n: string) => st.names.find((x: any) => x.leagueName === n);
    expect(by('EDUARDO MANZO R')).toMatchObject({ playerId: manzo, auto: true, yellows: 1, playerName: 'E. Manzo' });
    expect(by('GONZALO NUÑEZ R')).toMatchObject({ playerId: nunez, goals: 4 });
    expect(by('MARIO LAGOS V')).toMatchObject({ playerId: lagos });
    const p = (await api(`/api/matches/${played}`)).data.rows.find((r: any) => r.playerId === lagos);
    expect(p).toMatchObject({ red: true, redGames: 2, suspended: false });
    const next = (await api(`/api/matches/${manual}`)).data.rows.find((r: any) => r.playerId === lagos);
    expect(next.suspended).toBe(true);
    expect((await api(`/api/players/${lagos}/sports`)).data).toMatchObject({ suspended: true, suspension: { kind: 'fechas', games: 2 } });
    expect(st.categories.find((c: any) => c.id === CAT).lastRun).toMatchObject({ ok: true, linked: 2 });
    const stats = (await api(`/api/matches/stats?categoryId=${CAT}`)).data;
    expect(stats.league.goals).toEqual([{ name: 'G. Núñez', playerId: nunez, value: 4 }]);
  });

  it('una segunda lectura no duplica nada', async () => {
    const [run] = await syncLeague(env, TODAY, html);
    expect(run).toMatchObject({ ok: true, created: 0, linked: 0, results: 0, names: 0, sanctions: 0 });
    expect((await api(`/api/matches?categoryId=${CAT}`)).data.items).toHaveLength(2);
  });

  it('crea los partidos que faltan con resultado si ya se jugaron', async () => {
    expect((await api('/api/league/series/cat-dorados', { method: 'PUT', json: { leagueUrl: 'https://liganorte.cl/homepage/dorados/', leagueTeam: 'JUDICIALES SSR' } })).status).toBe(200);
    const runs = await syncLeague(env, TODAY, html, 'cat-dorados');
    expect(runs.map((r) => r.categoryId)).toEqual(['cat-dorados']);
    expect(runs[0]).toMatchObject({ ok: true, created: 2, results: 1 });
    const items = (await api('/api/matches?categoryId=cat-dorados')).data.items;
    expect(items.map((m: any) => [m.date, m.rival, m.played, m.goalsFor, m.goalsAgainst, m.field])).toEqual([
      ['2026-12-19', 'Aguilas', false, null, null, '7'],
      ['2026-12-05', 'Aguilas', true, 3, 3, '2'],
    ]);
  });

  it('respeta lo que se elige traer y anota el error si la página falla', async () => {
    const s = (await api('/api/league/settings')).data.settings;
    expect((await api('/api/league/settings', { method: 'PUT', json: { ...s, importFixture: false, importResults: false } })).status).toBe(200);
    await api('/api/league/series/cat-diamante', { method: 'PUT', json: { leagueUrl: 'https://liganorte.cl/homepage/diamante/', leagueTeam: 'AGUILAS SSR' } });
    const runs = await syncLeague(env, TODAY, async (u) => { if (u.includes('diamante')) throw new Error('HTTP 503'); return FULL; });
    expect(runs.find((r) => r.categoryId === 'cat-diamante')).toMatchObject({ ok: false, error: 'HTTP 503' });
    expect((await api('/api/matches?categoryId=cat-diamante')).data.items).toHaveLength(0);
    const st = (await api('/api/league/settings')).data;
    expect(st.settings).toMatchObject({ importFixture: false, lastOk: false });
  });

  it('vincula y desvincula a mano; valida la página de la liga', async () => {
    expect((await api('/api/league/names', { method: 'PUT', json: { categoryId: CAT, leagueName: 'MARIO LAGOS V', playerId: null } })).status).toBe(200);
    expect((await api(`/api/matches/${manual}`)).data.rows.find((r: any) => r.playerId === lagos).suspended).toBe(true); // la roja con 2 fechas ya quedó en la planilla
    await syncLeague(env, TODAY, html);
    const n = (await api('/api/league/settings')).data.names.find((x: any) => x.leagueName === 'MARIO LAGOS V');
    expect(n.playerId).toBeNull(); // lo que se quitó a mano no se vuelve a vincular solo
    expect((await api('/api/league/names', { method: 'PUT', json: { categoryId: CAT, leagueName: 'MARIO LAGOS V', playerId: lagos } })).status).toBe(200);
    expect((await api('/api/league/names', { method: 'PUT', json: { categoryId: CAT, leagueName: 'NADIE', playerId: lagos } })).status).toBe(404);
    expect((await api('/api/league/series/cat-junior', { method: 'PUT', json: { leagueUrl: 'https://otra.cl/x', leagueTeam: 'X' } })).status).toBe(400);
    expect((await api('/api/league/settings', { method: 'PUT', json: { name: '' } })).status).toBe(400);
  });
});

describe('calendario completo', () => {
  const TEAM = 'AGUILAS SSR';
  const season = (n: number): LeagueFull => ({
    groups: [], crests: {},
    fixture: Array.from({ length: n }, (_, i) => ({
      key: `full-${i}`, round: i + 1, date: `2027-${String(3 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
      time: '10:00', field: '1', home: TEAM, away: `RIVAL ${i}`, homeGoals: null, awayGoals: null,
    })) as any,
    scorers: Array.from({ length: n }, (_, i) => ({ name: `NOMBRE${i} APELLIDO`, team: TEAM, value: 1 })),
    yellows: [],
    sanctions: Array.from({ length: n }, (_, i) => ({ name: `NOMBRE${i} APELLIDO`, team: TEAM, games: 1, trRound: 1, returnRound: 3, state: 'x', reason: 'y' })),
  });
  const all = { name: 'L', siteUrl: 'https://liganorte.cl', autoDaily: true, importFixture: true, importResults: true, importStats: true, importSanctions: true, lastRunAt: null, lastOk: null };
  const cat = { id: 'cat-diamante', name: 'Diamante', team: TEAM };

  it('usa dos consultas aunque traiga 40 partidos, castigos y nombres', async () => {
    const q = countQueries(env.DB);
    expect(await applyLeague(q.db, TODAY, cat, season(40), all)).toMatchObject({ ok: true, created: 40, names: 40, sanctions: 40 });
    expect(q.count()).toBe(2);
    expect(await applyLeague(env.DB, TODAY, cat, season(40), all)).toMatchObject({ ok: true, created: 0, names: 0, sanctions: 0 });
  });

  it('si algo falla no guarda nada a medias', async () => {
    const bad = season(3);
    bad.fixture.forEach((f, i) => { f.key = `bad-${i}`; f.date = '2027-11-0' + (i + 1); f.away = `MALO ${i}`; });
    bad.sanctions = [{ ...bad.sanctions[0], name: 'OTRO NOMBRE', games: null as any }];
    await expect(applyLeague(env.DB, TODAY, cat, bad, all)).rejects.toThrow();
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM matches WHERE league_key LIKE 'bad-%'").first<{ n: number }>();
    expect(r!.n).toBe(0);
  });
});

describe('lectura con el diseño nuevo de la liga', () => {
  const D = 'cat-senior', DAY = '2027-03-22';
  it('lee la serie aunque todavía no tenga partidos, y después trae partidos y resultados una sola vez', async () => {
    const s = (await api('/api/league/settings')).data.settings;
    await api('/api/league/settings', { method: 'PUT', json: { ...s, importFixture: true, importResults: true, importStats: true, importSanctions: true } });
    expect((await api(`/api/league/series/${D}`, { method: 'PUT', json: { leagueUrl: 'https://liganorte.cl/homepage/dorados-a/', leagueTeam: 'AGUILAS D' } })).status).toBe(200);
    expect(await syncLeague(env, DAY, async () => LNF_EMPTY, D)).toMatchObject([{ ok: true, teams: 2, created: 0 }]);
    expect(await syncLeague(env, DAY, async () => LNF, D)).toMatchObject([{ ok: true, created: 2, results: 1, sanctions: 3 }]);
    expect(await syncLeague(env, DAY, async () => LNF, D)).toMatchObject([{ ok: true, created: 0, results: 0, sanctions: 0 }]);
    const items = (await api(`/api/matches?categoryId=${D}`)).data.items;
    expect(items.map((m: any) => [m.date, m.rival, m.played, m.goalsFor, m.goalsAgainst, m.field]).sort()).toEqual([
      ['2027-03-20', 'Judiciales', true, 3, 1, '5'],
      ['2027-03-27', 'Guga S', false, null, null, '8'],
    ]);
  });
});
