import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const S = 'season-2027'; // nombre "2026"
let p = '', loose = '';

const config = (senior: number) =>
  api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, rates: [{ categoryId: 'cat-senior', monthlyAmount: senior }] } });
const fees = async (id = p) => (await api(`/api/players/${id}/fees`)).data;
const months = async () => (await fees()).seasons[0].months as { month: number; state: string; amount: number }[];
const pay = (body: Record<string, unknown>) =>
  api(`/api/players/${p}/payments`, { method: 'POST', json: { seasonId: S, paidOn: '2026-05-02', method: 'transferencia', ...body } });

beforeAll(async () => {
  await config(15000);
  p = await createPlayer({ firstNames: 'Ana', lastNames: 'Rojas' });
  loose = await createPlayer({ firstNames: 'Sin', lastNames: 'Inscripción' });
  await api(`/api/players/${p}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: 'cat-senior', role: 'principal' }] } });
});

describe('pagos y meses sin cobro', () => {
  it('sin pagos debe toda la temporada (diciembre venció el 6)', async () => {
    const f = await fees();
    expect(f.status).toEqual({ status: 'atrasado', amountDue: 150000 });
    expect(f.seasons).toHaveLength(1);
    expect(f.seasons[0]).toMatchObject({ seasonId: S, seasonName: '2026', year: 2026, monthlyAmount: 15000, override: null });
    expect(f.seasons[0].months).toHaveLength(10);
  });

  it('registra un pago de varios meses', async () => {
    const r = await pay({ months: [3, 4, 5], amount: 45000 });
    expect(r.status).toBe(201);
    const f = await fees();
    expect(f.status).toEqual({ status: 'atrasado', amountDue: 105000, lastPaymentOn: '2026-05-02' });
    expect(f.seasons[0].months.filter((m: any) => m.state === 'pagado').map((m: any) => m.month)).toEqual([3, 4, 5]);
    expect(f.payments[0]).toMatchObject({ amount: 45000, months: [3, 4, 5], method: 'transferencia', source: 'manual', seasonName: '2026' });
  });

  it('no paga dos veces el mismo mes ni deja nada a medias', async () => {
    const r = await pay({ months: [5, 6], amount: 30000 });
    expect(r.status).toBe(409);
    expect(r.data.error).toBe('mes_ya_pagado');
    expect((await fees()).payments).toHaveLength(1);
    expect((await months()).find((m) => m.month === 6)!.state).toBe('vencido');
  });

  it('no paga meses fuera del calendario', async () => {
    const r = await pay({ months: [2], amount: 15000 });
    expect(r.status).toBe(409);
    expect(r.data.error).toBe('mes_no_cobrable');
  });

  it('no paga si el jugador no está inscrito en la temporada', async () => {
    const r = await api(`/api/players/${loose}/payments`, { method: 'POST', json: { seasonId: S, months: [3], paidOn: '2026-05-02', amount: 1, method: 'efectivo' } });
    expect(r.data.error).toBe('mes_no_cobrable');
  });

  it('marca y quita un mes sin cobro', async () => {
    expect((await api(`/api/players/${p}/waivers`, { method: 'PUT', json: { seasonId: S, month: 6, reason: 'lesión' } })).status).toBe(204);
    expect((await months()).find((m) => m.month === 6)!.state).toBe('sin_cobro');
    expect((await fees()).status.amountDue).toBe(90000);
    const paid = await api(`/api/players/${p}/waivers`, { method: 'PUT', json: { seasonId: S, month: 3, reason: 'lesión' } });
    expect(paid.status).toBe(409);
    expect(paid.data.error).toBe('mes_ya_pagado');
    const sc = await pay({ months: [6], amount: 15000 });
    expect(sc.data.error).toBe('mes_sin_cobro');
    expect((await api(`/api/players/${p}/waivers?seasonId=${S}&month=6`, { method: 'DELETE' })).status).toBe(204);
    expect((await months()).find((m) => m.month === 6)!.state).toBe('vencido');
  });

  it('el monto diferenciado cambia lo que debe, no lo pagado', async () => {
    await api(`/api/players/${p}/fee-override`, { method: 'PUT', json: { seasonId: S, monthlyAmount: 10000, reason: 'hermanos' } });
    const f = await fees();
    expect(f.status.amountDue).toBe(70000);
    expect(f.seasons[0].override).toEqual({ monthlyAmount: 10000, reason: 'hermanos' });
    expect(f.payments[0].amount).toBe(45000);
    await api(`/api/players/${p}/fee-override?seasonId=${S}`, { method: 'DELETE' });
  });

  it('cambiar el monto de la categoría no altera pagos registrados', async () => {
    await config(20000);
    const f = await fees();
    expect(f.payments[0].amount).toBe(45000);
    expect(f.status.amountDue).toBe(140000);
    await config(15000);
  });

  it('anular un pago libera sus meses', async () => {
    const id = (await fees()).payments[0].id;
    expect((await api(`/api/payments/${id}`, { method: 'DELETE' })).status).toBe(204);
    const f = await fees();
    expect(f.payments).toEqual([]);
    expect(f.seasons[0].months.slice(0, 3).map((m: any) => m.state)).toEqual(['vencido', 'vencido', 'vencido']);
    expect((await pay({ months: [3], amount: 15000 })).status).toBe(201);
  });

  it('jugador sin inscripción: sin información', async () => {
    expect(await fees(loose)).toEqual({ debts: [], howToPay: null, hasAccess: false, status: { status: 'sin_informacion' }, seasons: [], payments: [] });
    expect((await api('/api/players/nope/fees')).status).toBe(404);
  });
});

describe('abonos parciales', () => {
  let q = '';
  const payQ = (body: Record<string, unknown>, today = '2026-06-10') =>
    api(`/api/players/${q}/payments`, { method: 'POST', json: { paidOn: '2026-06-10', method: 'transferencia', ...body }, today });
  const qFees = async (today = '2026-06-10') => (await api(`/api/players/${q}/fees`, { today })).data;
  beforeAll(async () => {
    q = await createPlayer({ firstNames: 'Quique', lastNames: 'Abonos' });
    await api(`/api/players/${q}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: 'cat-senior', role: 'principal' }] } });
  });

  it('sin meses elegidos reparte desde el más antiguo y deja el resto abonado', async () => {
    const r = await payQ({ amount: 40000 });
    expect(r.status).toBe(201);
    expect(r.data.allocations).toEqual([
      { seasonId: S, month: 3, amount: 15000, full: true },
      { seasonId: S, month: 4, amount: 15000, full: true },
      { seasonId: S, month: 5, amount: 10000, full: false },
    ]);
    const m = (await qFees()).seasons[0].months;
    expect(m[2]).toMatchObject({ month: 5, state: 'vencido', paid: 10000, due: 5000 });
    expect((await qFees()).status.amountDue).toBe(5000 + 15000); // resto de mayo + junio (venció el 5)
  });

  it('el siguiente pago completa primero el mes abonado', async () => {
    const r = await payQ({ amount: 8000 });
    expect(r.data.allocations).toEqual([
      { seasonId: S, month: 5, amount: 5000, full: true },
      { seasonId: S, month: 6, amount: 3000, full: false },
    ]);
    const f = await qFees();
    expect(f.seasons[0].months[2].state).toBe('pagado');
    expect(f.payments[0].allocations.map((a: any) => a.month)).toEqual([5, 6]);
  });

  it('un abono dentro de plazo queda como abonado', async () => {
    const m = (await qFees('2026-06-04')).seasons[0].months;
    expect(m[3]).toMatchObject({ month: 6, state: 'abonado', paid: 3000, due: 12000 });
  });

  it('no acepta más de lo que se debe ni sin cobro sobre un mes con abono', async () => {
    const r = await payQ({ amount: 999999 });
    expect(r.status).toBe(409);
    expect(r.data).toMatchObject({ error: 'monto_excede', max: 12000 + 6 * 15000 });
    const w = await api(`/api/players/${q}/waivers`, { method: 'PUT', json: { seasonId: S, month: 6, reason: 'lesión' } });
    expect(w.data.error).toBe('mes_con_abono');
  });

  it('con meses elegidos abona solo esos', async () => {
    const r = await payQ({ seasonId: S, months: [9], amount: 5000 });
    expect(r.data.allocations).toEqual([{ seasonId: S, month: 9, amount: 5000, full: false }]);
    expect((await payQ({ seasonId: S, months: [9], amount: 20000 })).data.error).toBe('monto_excede');
  });
});
