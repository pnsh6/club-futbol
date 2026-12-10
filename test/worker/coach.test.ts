import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const S = 'season-2027';
const CAT = 'cat-senior';
let gk = '', def = '', hurt = '', red = '';
const enroll = (id: string) => api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: CAT, role: 'principal', shirtNumber: 9 }] } });
const newMatch = async (date: string, rival = 'Bomberos') => (await api('/api/matches', { method: 'POST', json: { categoryId: CAT, date, rival, presentationTime: null, kickoffTime: '10:00', field: '2', phrase: null } })).data.id as string;
const line = (playerId: string, over: Record<string, unknown> = {}) => ({ playerId, goals: 0, yellow: 0, red: false, redGames: null, ...over });

beforeAll(async () => {
  const p = (f: string, l: string, over: Record<string, unknown> = {}) => createPlayer({ firstNames: f, lastNames: l, birthDate: '1990-05-05', ...over });
  gk = await p('Manuel', 'Barraza Soto', { primaryPosition: 'AR', secondaryPositions: [] });
  def = await p('Ignacio', 'Rojas', { primaryPosition: 'LI', secondaryPositions: ['DFC'], nickname: 'Nacho' });
  hurt = await p('Jorge', 'Ramírez', { primaryPosition: 'VO', secondaryPositions: [] });
  red = await p('Cristóbal', 'Vega', { primaryPosition: 'DFC', secondaryPositions: [] });
  for (const id of [gk, def, hurt, red]) await enroll(id);
  await api(`/api/players/${hurt}/status`, { method: 'POST', json: { status: 'lesionado', date: '2026-11-20', note: 'desgarro' } });
  const m1 = await newMatch('2026-11-28', 'Bomberos');
  await api(`/api/matches/${m1}/sheet`, { method: 'PUT', json: { goalsFor: 2, goalsAgainst: 1, players: [line(gk), line(def, { goals: 2, yellow: 1 }), line(red, { red: true, redGames: 2 })] } });
});

describe('vista del entrenador', () => {
  it('plantel con condición, partidos y goles', async () => {
    const r = await api(`/api/coach/squad?categoryId=${CAT}`);
    expect(r.status).toBe(200);
    expect(r.data.total).toBe(1);
    const by = (id: string) => r.data.players.find((x: any) => x.playerId === id);
    expect(by(def)).toMatchObject({ name: 'I. Rojas', position: 'LI', positionName: 'Lateral izquierdo', played: 1, goals: 2, yellows: 1, injured: false, suspended: false });
    expect(by(hurt)).toMatchObject({ injured: true, played: 0 });
    expect(by(red)).toMatchObject({ suspended: true });
    expect(JSON.stringify(r.data)).not.toMatch(/fee|owes|cuota/);
  });

  it('detalle futbolístico del jugador con historial', async () => {
    const next = await newMatch('2026-12-12', 'Judiciales');
    await api(`/api/matches/${next}/players/${def}`, { method: 'PUT', json: { status: 'va' } });
    const d = (await api(`/api/coach/players/${def}`)).data;
    expect(d.player).toMatchObject({ nickname: 'Nacho', shirtNumber: 9, categoryName: 'Senior', positionName: 'Lateral izquierdo', secondary: ['Defensa central'] });
    expect(d.season).toMatchObject({ played: 1, total: 1, goals: 2, yellow: 1, red: 0 });
    expect(d.next).toMatchObject({ rival: 'Judiciales', status: 'va' });
    expect(d.matches[0]).toMatchObject({ rival: 'Bomberos', attended: true, goals: 2, goalsFor: 2 });
    expect(JSON.stringify(d)).not.toMatch(/rut|phone|email|fee/i);
    const v = (await api(`/api/coach/players/${red}`)).data;
    expect(v.events[0]).toMatchObject({ kind: 'roja', text: 'Roja vs Bomberos · 2 fechas' });
    const h = (await api(`/api/coach/players/${hurt}`)).data;
    expect(h.events[0]).toMatchObject({ kind: 'lesion', text: 'Lesionado · desgarro · 20/11 · sigue' });
  });

  it('guarda y lee la planificación del partido', async () => {
    const m = await newMatch('2026-12-19', 'Tribunales');
    expect((await api(`/api/matches/${m}/plan`)).data.plan).toBeNull();
    const slots = [gk, def, null];
    const ok = await api(`/api/matches/${m}/plan`, { method: 'PUT', json: { lines: [1, 2], slots, notes: ' Presión alta ' } });
    expect(ok.status).toBe(200);
    expect((await api(`/api/matches/${m}/plan`)).data.plan).toMatchObject({ lines: [1, 2], slots, notes: 'Presión alta' });
    expect((await api(`/api/matches/${m}/plan`, { method: 'PUT', json: { lines: [1, 2], slots: [gk, gk, null], notes: null } })).status).toBe(400);
    expect((await api(`/api/matches/${m}/plan`, { method: 'PUT', json: { lines: [2, 2], slots: [null, null, null, null], notes: null } })).status).toBe(400);
    expect((await api(`/api/matches/${m}/plan`, { method: 'PUT', json: { lines: [1, 2], slots: [null, null], notes: null } })).status).toBe(400);
    expect((await api(`/api/matches/${m}`, { method: 'DELETE' })).status).toBe(200);
  });

  it('formaciones guardadas sin repetir', async () => {
    const a = await api('/api/formations', { method: 'POST', json: { lines: [1, 3, 2, 1, 2, 2] } });
    expect(a.status).toBe(201);
    const b = await api('/api/formations', { method: 'POST', json: { lines: [1, 3, 2, 1, 2, 2] } });
    expect(b.data.id).toBe(a.data.id);
    expect((await api('/api/formations')).data.items).toEqual([{ id: a.data.id, lines: [1, 3, 2, 1, 2, 2] }]);
    expect((await api('/api/formations', { method: 'POST', json: { lines: [1, 6, 6] } })).status).toBe(400);
  });
});
