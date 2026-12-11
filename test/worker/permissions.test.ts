import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const S = 'season-2027';
const MINE = 'cat-super-senior';
const OTHER = 'cat-dorados';
let pid = '', other = '', mine = '', theirs = '';
const enroll = (id: string, cat: string) => api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: cat, role: 'principal', shirtNumber: 7 }] } });
const newMatch = async (cat: string) => (await api('/api/matches', { method: 'POST', json: { categoryId: cat, date: '2026-12-20', rival: 'Bomberos', presentationTime: null, kickoffTime: '10:00', field: '2', phrase: null } })).data.id as string;

const DT = { role: 'dt', categories: [MINE] };
const PF = { role: 'pf', categories: [MINE] };

beforeAll(async () => {
  pid = await createPlayer({ birthDate: '1985-01-01', healthProviderName: 'Banmédica', allergies: 'maní', emergencyName: 'Rosa' });
  other = await createPlayer({ birthDate: '1980-01-01' });
  await enroll(pid, MINE);
  await enroll(other, OTHER);
  mine = await newMatch(MINE);
  theirs = await newMatch(OTHER);
  await api(`/api/matches/${mine}/players/${pid}`, { method: 'PUT', json: { status: 'va' } });
});

describe('directorio solo mira', () => {
  it('lee todo, no escribe', async () => {
    const as = { role: 'directorio' };
    expect((await api('/api/players', { as })).status).toBe(200);
    expect((await api('/api/caja/summary', { as })).status).toBe(200);
    expect((await api(`/api/players/${pid}`, { method: 'PUT', json: {}, as })).status).toBe(403);
    expect((await api('/api/caja/incomes', { method: 'POST', json: {}, as })).status).toBe(403);
    expect((await api('/api/users', { as })).status).toBe(403);
  });
});

describe('contador', () => {
  it('ve contacto pero no salud ni documentos', async () => {
    const r = await api(`/api/players/${pid}`, { as: { role: 'contador' } });
    expect(r.status).toBe(200);
    expect(r.data.player.phone).toBe('+56911111111');
    expect(r.data.player.allergies).toBeNull();
    expect(r.data.player.healthProviderName).toBeNull();
    expect(r.data.player.emergencyName).toBeNull();
    expect(r.data.documents).toEqual([]);
    expect((await api(`/api/matches/${mine}`, { as: { role: 'contador' } })).status).toBe(403);
  });
});

describe('DT y PF', () => {
  it('solo sus categorías', async () => {
    expect((await api(`/api/matches?categoryId=${MINE}`, { as: DT })).status).toBe(200);
    expect((await api(`/api/matches?categoryId=${OTHER}`, { as: DT })).status).toBe(403);
    expect((await api('/api/matches', { as: DT })).status).toBe(403);
    expect((await api(`/api/coach/squad?categoryId=${OTHER}`, { as: DT })).status).toBe(403);
    expect((await api(`/api/matches/${theirs}`, { as: DT })).status).toBe(403);
    expect((await api(`/api/matches/${theirs}/plan`, { as: DT })).status).toBe(403);
    expect((await api(`/api/coach/players/${other}`, { as: DT })).status).toBe(403);
    expect((await api(`/api/coach/players/${pid}`, { as: DT })).status).toBe(200);
  });
  it('nunca recibe cuotas', async () => {
    const r = await api(`/api/matches/${mine}`, { as: DT });
    expect(r.status).toBe(200);
    expect(r.data.rows.every((x: any) => x.owes === false)).toBe(true);
    expect((await api(`/api/players/${pid}/fees`, { as: DT })).status).toBe(403);
    expect((await api('/api/players', { as: DT })).status).toBe(403);
  });
  it('el DT planifica, el PF solo mira', async () => {
    const plan = { lines: [1, 4, 4, 2], slots: Array(11).fill(null), notes: null };
    expect((await api(`/api/matches/${mine}/plan`, { method: 'PUT', json: plan, as: PF })).status).toBe(403);
    expect((await api(`/api/matches/${mine}/plan`, { method: 'PUT', json: plan, as: DT })).status).toBe(200);
    expect((await api(`/api/matches/${mine}/plan`, { as: PF })).status).toBe(200);
  });
});

describe('jugador', () => {
  const as = () => ({ role: 'jugador', categories: [MINE], player: pid });
  it('ve su ficha, sus cuotas y sus partidos; no los de otros', async () => {
    expect((await api(`/api/players/${pid}`, { as: as() })).status).toBe(200);
    expect((await api(`/api/players/${pid}/fees`, { as: as() })).status).toBe(200);
    expect((await api(`/api/players/${pid}/sports`, { as: as() })).status).toBe(200);
    expect((await api(`/api/players/${other}`, { as: as() })).status).toBe(403);
    expect((await api('/api/players', { as: as() })).status).toBe(403);
    expect((await api(`/api/players/${pid}`, { method: 'PUT', json: {}, as: as() })).status).toBe(403);
  });
  it('estadísticas solo de su categoría', async () => {
    expect((await api(`/api/matches?categoryId=${MINE}`, { as: as() })).status).toBe(200);
    expect((await api(`/api/matches/stats?categoryId=${MINE}`, { as: as() })).status).toBe(200);
    expect((await api(`/api/matches/stats?categoryId=${OTHER}`, { as: as() })).status).toBe(403);
    expect((await api(`/api/matches/${mine}`, { as: as() })).status).toBe(403);
  });
});

describe('secretario', () => {
  it('edita fichas y partidos, no pagos', async () => {
    const as = { role: 'secretario' };
    expect((await api(`/api/players/${pid}/fees`, { as })).status).toBe(200);
    expect((await api(`/api/players/${pid}/payments`, { method: 'POST', json: {}, as })).status).toBe(403);
    expect((await api(`/api/matches/${mine}/players/${pid}`, { method: 'PUT', json: { status: 'no_va' }, as })).status).toBe(200);
  });
});

describe('baja', () => {
  it('un jugador dado de baja pierde el acceso', async () => {
    const id = await createPlayer();
    await api(`/api/players/${id}/access`, { method: 'POST' });
    expect((await api(`/api/players/${id}/access`)).data.state).toBe('pendiente');
    await api(`/api/players/${id}/status`, { method: 'POST', json: { status: 'baja', date: '2026-12-07', note: null, leaveReason: 'otro' } });
    expect((await api(`/api/players/${id}/access`)).data.state).toBe('sin_acceso');
  });
});
