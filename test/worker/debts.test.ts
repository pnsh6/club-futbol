import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer, nextRut } from './helpers';

const S = 'season-2027';
const CAT = 'cat-senior';
let known = '';
let debtId = '';
let newPlayerId = '';
const enroll = (id: string) => api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: CAT, role: 'principal', shirtNumber: 10 }] } });

beforeAll(async () => {
  known = await createPlayer({ firstNames: 'Gonzalo', lastNames: 'Núñez Pino', birthDate: '1985-02-02' });
  await enroll(known);
});

describe('deudas de temporadas anteriores', () => {
  it('registra la deuda de un jugador que ya está', async () => {
    const r = await api('/api/debts', { method: 'POST', json: { year: 2026, playerId: known, amount: 60000, concepts: ['cuotas'], detail: 'Cuotas sep a dic 2026', dueOn: '2027-05-05' } });
    expect(r.status).toBe(201);
    debtId = r.data.id;
    const dup = await api('/api/debts', { method: 'POST', json: { year: 2026, playerId: known, amount: 1000, concepts: ['otro'] } });
    expect(dup.status).toBe(409);
    expect(dup.data.error).toBe('deuda_duplicada');
  });

  it('crea a la persona si no está en la app', async () => {
    const rut = nextRut();
    const r = await api('/api/debts', { method: 'POST', json: {
      year: 2026, amount: 90000, concepts: ['cuotas', 'indumentaria', 'cuotas'], detail: null, dueOn: '2027-04-05',
      newPlayer: { rut, firstNames: 'Luis', lastNames: 'Soto Vera', birthDate: '1980-01-01' },
    } });
    expect(r.status).toBe(201);
    newPlayerId = r.data.playerId;
    const p = (await api(`/api/players/${newPlayerId}`)).data;
    expect(p.player).toMatchObject({ firstNames: 'Luis', lastNames: 'Soto Vera', status: 'activo' });
    const again = await api('/api/debts', { method: 'POST', json: { year: 2026, amount: 1, concepts: ['otro'], newPlayer: { rut, firstNames: 'X', lastNames: 'Y', birthDate: '1980-01-01' } } });
    expect(again.data.error).toBe('rut_duplicado');
    const neither = await api('/api/debts', { method: 'POST', json: { year: 2026, amount: 1, concepts: ['otro'] } });
    expect(neither.status).toBe(400);
  });

  it('pagos, condonación y saldo', async () => {
    const over = await api(`/api/debts/${debtId}/payments`, { method: 'POST', json: { paidOn: '2026-12-07', amount: 70000, method: 'transferencia' } });
    expect(over.status).toBe(409);
    expect(over.data).toMatchObject({ error: 'monto_excede', max: 60000 });
    const pay = await api(`/api/debts/${debtId}/payments`, { method: 'POST', json: { paidOn: '2026-12-07', amount: 30000, method: 'transferencia', note: null } });
    expect(pay.status).toBe(201);
    const w = await api(`/api/debts/${debtId}/waive`, { method: 'PUT', json: { amount: 5000, reason: 'Acuerdo directiva' } });
    expect(w.data).toMatchObject({ paid: 30000, waived: 5000, balance: 25000, waivedReason: 'Acuerdo directiva' });
    expect((await api(`/api/debts/${debtId}/waive`, { method: 'PUT', json: { amount: 5000 } })).status).toBe(400);
    const low = await api(`/api/debts/${debtId}`, { method: 'PUT', json: { amount: 20000, concepts: ['cuotas'], detail: null, dueOn: '2027-05-05' } });
    expect(low.data).toMatchObject({ error: 'monto_menor_que_pagado', min: 35000 });
  });

  it('lista del año con resumen', async () => {
    const r = await api('/api/debts?year=2026');
    expect(r.data.summary).toEqual({ total: 150000, paid: 30000, waived: 5000, pending: 115000, owing: 2 });
    expect(r.data.items.map((i: any) => i.shortName)).toEqual(['Luis Soto', 'Gonzalo Núñez']);
    expect(r.data.items[1]).toMatchObject({ balance: 25000, lastPaidOn: '2026-12-07', concepts: ['cuotas'] });
    expect(r.data.items[0].concepts).toEqual(['cuotas', 'indumentaria']);
    // Categoría de la temporada actual, para filtrar; quien no está inscrito va sin categoría.
    expect(r.data.items[1]).toMatchObject({ categoryId: CAT, categoryName: 'Senior' });
    expect(r.data.items[0]).toMatchObject({ categoryId: null, categoryName: null });
  });

  it('el estado de cuotas trae la deuda anterior aparte', async () => {
    const list = (await api('/api/players?status=todos')).data.items;
    expect(list.find((p: any) => p.id === known).fee.oldDebt).toEqual({ year: 2026, balance: 25000, dueOn: '2027-05-05', overdue: false });
    const f = (await api(`/api/players/${known}/fees`)).data;
    expect(f.debts[0]).toMatchObject({ balance: 25000, payments: [{ amount: 30000 }] });
    expect(f.status.oldDebt.balance).toBe(25000);
  });

  it('no bloquea la inscripción 2027', async () => {
    expect((await enroll(newPlayerId)).status).toBe(200);
  });

  it('pasado el plazo queda no habilitado para el DT, sin montos', async () => {
    const before = (await api(`/api/coach/squad?categoryId=${CAT}`, { today: '2027-04-05' })).data.players;
    expect(before.find((p: any) => p.playerId === newPlayerId).blocked).toBe(false);
    const after = await api(`/api/coach/squad?categoryId=${CAT}`, { today: '2027-04-06' });
    expect(after.data.players.find((p: any) => p.playerId === newPlayerId).blocked).toBe(true);
    expect(after.data.players.find((p: any) => p.playerId === known).blocked).toBe(false);
    expect(JSON.stringify(after.data)).not.toMatch(/balance|amount|debt/i);
    const d = (await api(`/api/coach/players/${newPlayerId}`, { today: '2027-04-06' })).data;
    expect(d.condition.blocked).toBe(true);
    const m = (await api('/api/matches', { method: 'POST', json: { categoryId: CAT, date: '2027-04-10', rival: 'Bomberos', presentationTime: null, kickoffTime: '10:00', field: '2', phrase: null } })).data.id;
    await api(`/api/matches/${m}/players/${newPlayerId}`, { method: 'PUT', json: { status: 'va' } });
    const md = (await api(`/api/matches/${m}`, { today: '2027-04-06' })).data;
    expect(md.rows.find((r: any) => r.playerId === newPlayerId)).toMatchObject({ blocked: true });
  });

  it('Caja suma lo cobrado de deudas aparte de las cuotas', async () => {
    const s = (await api('/api/caja/summary?month=2026-12')).data;
    const mv = s.movements.find((m: any) => m.kind === 'deudas');
    expect(mv).toMatchObject({ description: 'Deudas 2026 cobradas', amount: 30000 });
    expect(s.movements.some((m: any) => m.kind === 'cuotas')).toBe(false);
  });

  it('datos para transferir', async () => {
    expect((await api('/api/fees/how-to-pay', { method: 'PUT', json: { text: 'Cuenta Vista 123' } })).data).toEqual({ text: 'Cuenta Vista 123' });
    expect((await api(`/api/players/${known}/fees`)).data.howToPay).toBe('Cuenta Vista 123');
  });

  it('permisos: el secretario no registra deudas, el jugador ve la suya', async () => {
    expect((await api('/api/debts?year=2026', { as: { role: 'secretario' } })).status).toBe(403);
    expect((await api('/api/debts', { method: 'POST', as: { role: 'directorio' }, json: {} })).status).toBe(403);
    expect((await api('/api/debts?year=2026', { as: { role: 'contador' } })).status).toBe(200);
    const own = await api(`/api/players/${known}/fees`, { as: { role: 'jugador', player: known } });
    expect(own.status).toBe(200);
    expect(own.data.debts[0].balance).toBe(25000);
    expect((await api(`/api/debts/${debtId}/payments`, { method: 'POST', as: { role: 'jugador', player: known }, json: {} })).status).toBe(403);
  });

  it('anular un pago y borrar la deuda', async () => {
    const f = (await api(`/api/players/${known}/fees`)).data;
    expect((await api(`/api/debt-payments/${f.debts[0].payments[0].id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await api(`/api/players/${known}/fees`)).data.debts[0].balance).toBe(55000);
    expect((await api(`/api/debts/${debtId}`, { method: 'DELETE' })).status).toBe(204);
    expect((await api(`/api/players/${known}/fees`)).data.debts).toEqual([]);
  });
});
