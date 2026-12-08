import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

// TODAY en helpers = 2026-12-07
const liga = { description: 'Inscripción liga 2026', categoryId: 'liga', kind: 'cuotas', amount: 720000, installments: 6, firstDue: '2026-07-30' };
const S = 'season-2027';

async function setupFees() {
  await api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, rates: [{ categoryId: 'cat-senior', monthlyAmount: 15000 }] } });
  const p = await createPlayer();
  await api(`/api/players/${p}/enrollments`, { method: 'PUT', json: { seasonId: S, items: [{ categoryId: 'cat-senior', role: 'principal' }] } });
  return p;
}

describe('caja del club', () => {
  beforeEach(async () => {
    await env.DB.batch(['expense_payments', 'expenses', 'other_incomes', 'cash_opening', 'payment_months', 'payments'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  });

  it('gasto mensual que empezó antes: marca pagados los primeros meses con su fecha de vencimiento', async () => {
    const body = { description: 'Arbitrajes', categoryId: 'liga', kind: 'mensual', amount: 40000, firstDue: '2026-03-30' };
    // Hoy (07-12) ya vencieron marzo a noviembre: 9 meses.
    expect((await api('/api/caja/expenses', { method: 'POST', json: { ...body, paidCount: 10 } })).data.error).toBe('datos_invalidos');
    const r = await api('/api/caja/expenses', { method: 'POST', json: { ...body, paidCount: 8 } });
    expect(r.status).toBe(201);
    const g = (await api(`/api/caja/expenses/${r.data.id}`)).data;
    expect(g.items.slice(0, 8).every((i: any) => i.paidOn === i.dueOn)).toBe(true);
    expect(g.items[8]).toMatchObject({ dueOn: '2026-11-30', paidOn: null, overdue: true });
    expect(g.paid).toBe(320000);
  });

  it('gasto en cuotas: calendario, pagar, no pagar dos veces y anular', async () => {
    const r = await api('/api/caja/expenses', { method: 'POST', json: liga });
    expect(r.status).toBe(201);
    const id = r.data.id;
    const g = await api(`/api/caja/expenses/${id}`);
    expect(g.data.items.map((i: any) => i.dueOn)).toEqual(['2026-07-30', '2026-08-30', '2026-09-30', '2026-10-30', '2026-11-30', '2026-12-30']);
    expect(g.data.items[4].overdue).toBe(true);
    expect(g.data.items[5].overdue).toBe(false);
    expect(g.data.remaining).toBe(720000);

    const pay = await api(`/api/caja/expenses/${id}/payments/1`, { method: 'POST', json: { paidOn: '2026-07-28' } });
    expect(pay.status).toBe(201);
    expect(pay.data.paid).toBe(120000);
    expect(pay.data.items[0].paidOn).toBe('2026-07-28');
    expect((await api(`/api/caja/expenses/${id}/payments/1`, { method: 'POST', json: { paidOn: '2026-07-28' } })).data.error).toBe('cuota_ya_pagada');
    expect((await api(`/api/caja/expenses/${id}/payments/9`, { method: 'POST', json: { paidOn: '2026-07-28' } })).data.error).toBe('cuota_invalida');
    const del = await api(`/api/caja/expenses/${id}/payments/1`, { method: 'DELETE' });
    expect(del.data.paid).toBe(0);
  });

  it('valida los datos del gasto', async () => {
    const bad = async (over: any) => (await api('/api/caja/expenses', { method: 'POST', json: { ...liga, ...over } })).status;
    expect(await bad({ installments: 1 })).toBe(400);
    expect(await bad({ amount: 0 })).toBe(400);
    expect(await bad({ categoryId: 'nope' })).toBe(400);
    expect(await bad({ firstDue: '30-07-2026' })).toBe(400);
    expect(await bad({ kind: 'mensual', paidOn: '2026-07-01' })).toBe(400);
  });

  it('resumen: disponible desde el saldo inicial, por pagar, atrasado y movimientos del mes', async () => {
    const player = await setupFees();
    await api('/api/caja/opening', { method: 'PUT', json: { amount: 1000000, asOf: '2026-11-01' } });
    // Cuota de jugador en diciembre (entra) y una de octubre (antes del saldo inicial, no cuenta).
    await api(`/api/players/${player}/payments`, { method: 'POST', json: { seasonId: S, months: [3], paidOn: '2026-10-02', amount: 15000, method: 'transferencia' } });
    await api(`/api/players/${player}/payments`, { method: 'POST', json: { seasonId: S, months: [4], paidOn: '2026-12-02', amount: 15000, method: 'transferencia' } });
    await api('/api/caja/incomes', { method: 'POST', json: { receivedOn: '2026-12-05', amount: 150000, kind: 'auspicio', description: 'Ferretería El Sol' } });
    const ligaId = (await api('/api/caja/expenses', { method: 'POST', json: liga })).data.id;
    for (const [seq, d] of [[1, '2026-07-28'], [2, '2026-08-29'], [3, '2026-09-30'], [4, '2026-10-27']] as const) {
      await api(`/api/caja/expenses/${ligaId}/payments/${seq}`, { method: 'POST', json: { paidOn: d } });
    }
    await api('/api/caja/expenses', { method: 'POST', json: { description: 'Arbitraje fecha 12', categoryId: 'otros', kind: 'una_vez', amount: 40000, firstDue: '2026-12-03', paidOn: '2026-12-03' } });
    await api('/api/caja/expenses', { method: 'POST', json: { description: 'Redes sociales', categoryId: 'redes', kind: 'mensual', amount: 25000, firstDue: '2026-12-15' } });

    const s = await api('/api/caja/summary');
    expect(s.status).toBe(200);
    expect(s.data.available).toBe(1000000 + 15000 + 150000 - 40000);
    expect(s.data.pending).toBe(120000 + 120000 + 25000);
    expect(s.data.overdue).toBe(120000);
    expect(s.data.after).toBe(s.data.available - s.data.pending);
    expect(s.data.upcoming.map((u: any) => [u.description, u.seq, u.of, u.dueOn, u.overdue])).toEqual([
      ['Inscripción liga 2026', 5, 6, '2026-11-30', true],
      ['Redes sociales', 1, null, '2026-12-15', false],
      ['Inscripción liga 2026', 6, 6, '2026-12-30', false],
    ]);
    expect(s.data.month).toBe('2026-12');
    expect(s.data.movements.map((m: any) => [m.kind, m.description, m.amount])).toEqual([
      ['ingreso', 'Ferretería El Sol', 150000],
      ['gasto', 'Arbitraje fecha 12', -40000],
      ['cuotas', 'Cuotas recibidas', 15000],
    ]);
    const oct = await api('/api/caja/summary?month=2026-10');
    expect(oct.data.movements.map((m: any) => m.description)).toEqual(['Inscripción liga 2026 · cuota 4 de 6', 'Cuotas recibidas']);
    expect(s.data.expenses.find((e: any) => e.id === ligaId)).toMatchObject({ paidCount: 4, itemCount: 6, paid: 480000, remaining: 240000, nextDue: '2026-11-30' });
  });

  it('terminar un gasto mensual deja de sumarlo', async () => {
    const id = (await api('/api/caja/expenses', { method: 'POST', json: { description: 'Redes', categoryId: 'redes', kind: 'mensual', amount: 25000, firstDue: '2026-10-15' } })).data.id;
    expect((await api(`/api/caja/expenses/${id}`)).data.items).toHaveLength(3);
    const end = await api(`/api/caja/expenses/${id}/end`, { method: 'PUT', json: { endedOn: '2026-10-15' } });
    expect(end.data.items).toHaveLength(1);
    expect((await api(`/api/caja/expenses/${id}/end`, { method: 'PUT', json: { endedOn: '2026-01-01' } })).status).toBe(400);
    const liga1 = (await api('/api/caja/expenses', { method: 'POST', json: liga })).data.id;
    expect((await api(`/api/caja/expenses/${liga1}/end`, { method: 'PUT', json: { endedOn: '2026-10-15' } })).data.error).toBe('solo_mensual');
  });

  it('borrar un gasto con pagos y un ingreso', async () => {
    const id = (await api('/api/caja/expenses', { method: 'POST', json: { ...liga } })).data.id;
    await api(`/api/caja/expenses/${id}/payments/1`, { method: 'POST', json: { paidOn: '2026-07-28' } });
    expect((await api(`/api/caja/expenses/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await api(`/api/caja/expenses/${id}`)).status).toBe(404);
    const inc = (await api('/api/caja/incomes', { method: 'POST', json: { receivedOn: '2026-12-05', amount: 1000, kind: 'rifa', description: 'Rifa' } })).data.id;
    expect((await api(`/api/caja/incomes/${inc}`, { method: 'DELETE' })).status).toBe(200);
    expect((await api('/api/caja/summary')).data.available).toBe(0);
  });

  it('comprobante de un pago de gasto', async () => {
    const id = (await api('/api/caja/expenses', { method: 'POST', json: liga })).data.id;
    await api(`/api/caja/expenses/${id}/payments/1`, { method: 'POST', json: { paidOn: '2026-07-28' } });
    const f = new FormData();
    f.set('file', new File([new Uint8Array([37, 80, 68, 70])], 'comprobante.pdf', { type: 'application/pdf' }));
    const up = await api(`/api/caja/expenses/${id}/payments/1/receipt`, { method: 'PUT', body: f });
    expect(up.status).toBe(200);
    expect(up.data.url).toMatch(/^\/api\/files\/caja\/pagos\//);
    expect((await api(up.data.url)).status).toBe(200);
    expect((await api(`/api/caja/expenses/${id}`)).data.items[0].receiptUrl).toBe(up.data.url);
  });

  it('categorías: agregar, renombrar y no repetir', async () => {
    const add = await api('/api/caja/categories', { method: 'POST', json: { name: 'Arbitraje' } });
    expect(add.status).toBe(201);
    expect(add.data.items.map((c: any) => c.name)).toContain('Arbitraje');
    expect((await api('/api/caja/categories', { method: 'POST', json: { name: 'Liga' } })).status).toBe(409);
    const ren = await api('/api/caja/categories/redes', { method: 'PUT', json: { name: 'Redes y web' } });
    expect(ren.data.items.find((c: any) => c.id === 'redes').name).toBe('Redes y web');
  });
});
