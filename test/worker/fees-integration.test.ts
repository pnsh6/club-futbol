import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const S = 'season-2027'; // nombre "2026"
let late = '', ok = '', junior = '', next = '';

beforeAll(async () => {
  await api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, rates: [{ categoryId: 'cat-senior', monthlyAmount: 15000 }, { categoryId: 'cat-junior', monthlyAmount: 8000 }] } });
  late = await createPlayer({ firstNames: 'Beto', lastNames: 'Atrasado' });
  ok = await createPlayer({ firstNames: 'Carlos', lastNames: 'Aldía' });
  junior = await createPlayer({ firstNames: 'Diego', lastNames: 'Junior', birthDate: '2006-01-01', joinedOn: '2026-11-15' });
  const enroll = (id: string, cat: string, season = S) =>
    api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: season, items: [{ categoryId: cat, role: 'principal' }] } });
  await enroll(late, 'cat-senior');
  await enroll(ok, 'cat-senior');
  await enroll(junior, 'cat-junior');
  await api(`/api/players/${ok}/payments`, { method: 'POST', json: { seasonId: S, months: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], paidOn: '2026-03-03', amount: 150000, method: 'transferencia' } });
  await api(`/api/players/${late}/payments`, { method: 'POST', json: { seasonId: S, months: [3], paidOn: '2026-03-04', amount: 15000, method: 'efectivo' } });
  await api(`/api/players/${late}/waivers`, { method: 'PUT', json: { seasonId: S, month: 4, reason: 'lesión' } });
  next = (await api('/api/seasons', { method: 'POST', json: { name: '2027' } })).data.id;
});

describe('cuotas en el plantel y la ficha', () => {
  it('el plantel muestra el estado real y filtra por cuotas', async () => {
    const items = (await api('/api/players')).data.items as any[];
    const by = (id: string) => items.find((i) => i.id === id).fee;
    expect(by(late)).toEqual({ status: 'atrasado', amountDue: 120000, lastPaymentOn: '2026-03-04' });
    expect(by(ok)).toEqual({ status: 'al_dia', amountDue: 0, lastPaymentOn: '2026-03-03' });
    expect(by(junior)).toEqual({ status: 'atrasado', amountDue: 16000 });
    const atrasados = (await api('/api/players?fee=atrasado')).data.items.map((i: any) => i.id);
    expect(atrasados.sort()).toEqual([late, junior].sort());
  });

  it('la ficha trae la deuda', async () => {
    const d = (await api(`/api/players/${late}`)).data;
    expect(d.fee).toMatchObject({ status: 'atrasado', amountDue: 120000 });
  });
});

describe('deuda bloquea la temporada siguiente', () => {
  it('no inscribe en 2027 a quien debe 2026, y sí tras pagar', async () => {
    const body = { seasonId: next, items: [{ categoryId: 'cat-senior', role: 'principal' }] };
    const r = await api(`/api/players/${late}/enrollments`, { method: 'PUT', json: body, today: '2027-01-10' });
    expect(r.status).toBe(409);
    expect(r.data).toMatchObject({ error: 'deuda_pendiente', amount: 120000 });
    expect((await api(`/api/players/${ok}/enrollments`, { method: 'PUT', json: body, today: '2027-01-10' })).status).toBe(200);
    await api(`/api/players/${late}/payments`, { method: 'POST', json: { seasonId: S, months: [5, 6, 7, 8, 9, 10, 11, 12], paidOn: '2027-01-10', amount: 120000, method: 'transferencia' }, today: '2027-01-10' });
    expect((await api(`/api/players/${late}/enrollments`, { method: 'PUT', json: body, today: '2027-01-10' })).status).toBe(200);
  });

  it('editar inscripciones existentes de la temporada en curso no se bloquea', async () => {
    const r = await api(`/api/players/${junior}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: 'cat-junior', role: 'principal', shirtNumber: 9 }] } });
    expect(r.status).toBe(200);
  });
});

describe('vista por mes', () => {
  it('resume y lista el mes', async () => {
    const { status, data } = await api(`/api/fees/month?seasonId=${S}&month=4`);
    expect(status).toBe(200);
    expect(data.month).toBe(4);
    // Carlos pagó abril el 03-03: cuenta como pagado por adelantado.
    expect(data.summary).toEqual({ collected: 15000, inAdvance: 15000, pending: 0, waived: 1 });
    expect(data.rows.map((r: any) => [r.fullName, r.state])).toEqual([['Carlos Aldía', 'pagado'], ['Beto Atrasado', 'sin_cobro']]);
  });
  it('incluye al que llegó en noviembre y filtra por categoría', async () => {
    const nov = (await api(`/api/fees/month?seasonId=${S}&month=11`)).data;
    expect(nov.rows.find((r: any) => r.playerId === junior)).toMatchObject({ categoryName: 'Junior', state: 'vencido', amount: 8000 });
    const j = (await api(`/api/fees/month?seasonId=${S}&month=11&categoryId=cat-junior`)).data;
    expect(j.rows.map((r: any) => r.playerId)).toEqual([junior]);
    expect(j.summary.pending).toBe(8000);
  });
  it('mes inválido', async () => {
    expect((await api(`/api/fees/month?seasonId=${S}&month=13`)).status).toBe(400);
  });
});

describe('hallazgos de revisión', () => {
  it('un mes de la temporada anterior aún en plazo también bloquea la nueva temporada', async () => {
    const p = await createPlayer({ firstNames: 'Eva', lastNames: 'Plazo' });
    await api(`/api/players/${p}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: 'cat-senior', role: 'principal' }] }, today: '2026-12-03' });
    await api(`/api/players/${p}/payments`, { method: 'POST', json: { seasonId: S, months: [3, 4, 5, 6, 7, 8, 9, 10, 11], paidOn: '2026-12-01', amount: 135000, method: 'transferencia' }, today: '2026-12-03' });
    const r = await api(`/api/players/${p}/enrollments`, { method: 'PUT', json: { seasonId: next, items: [{ categoryId: 'cat-senior', role: 'principal' }] }, today: '2026-12-03' });
    expect(r.status).toBe(409);
    expect(r.data).toMatchObject({ error: 'deuda_pendiente', amount: 15000 });
  });

  it('no registra pagos de $0 ni sin monto configurado', async () => {
    const zero = await api(`/api/players/${late}/payments`, { method: 'POST', json: { seasonId: S, months: [5], paidOn: '2026-05-02', amount: 0, method: 'efectivo' } });
    expect(zero.status).toBe(400);
    const p = await createPlayer({ firstNames: 'Sin', lastNames: 'Monto', birthDate: '1960-01-01' });
    await api(`/api/players/${p}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: 'cat-diamante', role: 'principal' }] } });
    const r = await api(`/api/players/${p}/payments`, { method: 'POST', json: { seasonId: S, months: [5], paidOn: '2026-05-02', amount: 1000, method: 'efectivo' } });
    expect(r.status).toBe(409);
    expect(r.data.error).toBe('sin_monto');
  });
});

describe('categoría que deja de jugar', () => {
  it('Junior no juega la temporada siguiente pero su deuda y su monto siguen', async () => {
    expect((await api('/api/categories/cat-junior', { method: 'PUT', json: { name: 'Junior', kind: 'serie', minAge: 18, maxPlayers: 30, seasonId: next, active: false } })).status).toBe(200);
    expect((await api(`/api/categories?seasonId=${next}`)).data.items.find((c: any) => c.id === 'cat-junior').active).toBe(false);
    expect((await api(`/api/categories?seasonId=${S}`)).data.items.find((c: any) => c.id === 'cat-junior').active).toBe(true);
    // El año en que jugó conserva su monto, y el jugador sigue debiendo.
    const cfg = (await api(`/api/fees/config?seasonId=${S}`)).data;
    expect(cfg.rates.find((r: any) => r.categoryId === 'cat-junior').monthlyAmount).toBe(8000);
    expect((await api(`/api/players/${junior}`)).data.fee).toMatchObject({ status: 'atrasado', amountDue: 16000 });
    // Se le puede cobrar.
    expect((await api(`/api/players/${junior}/payments`, { method: 'POST', json: { seasonId: S, months: [11, 12], paidOn: '2026-12-20', amount: 16000, method: 'transferencia' } })).status).toBe(201);
    expect((await api(`/api/players/${junior}`)).data.fee).toMatchObject({ status: 'al_dia' });
  });
});
