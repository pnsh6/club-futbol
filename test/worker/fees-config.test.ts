import { describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const S = 'season-2027';

describe('configuración de cuotas', () => {
  it('sin configurar: calendario por defecto y categorías sin monto', async () => {
    const { status, data } = await api(`/api/fees/config?seasonId=${S}`);
    expect(status).toBe(200);
    expect(data.settings).toEqual({ startMonth: 3, endMonth: 12, dueDay: 5 });
    expect(data.rates.length).toBeGreaterThan(0);
    expect(data.rates.every((r: any) => r.monthlyAmount === null)).toBe(true);
    expect(data.rates.find((r: any) => r.categoryId === 'cat-senior').categoryName).toBe('Senior');
    expect(data.rates.find((r: any) => r.categoryId === 'cat-primera')).toBeUndefined();
  });

  it('guarda calendario y montos, y null borra el monto', async () => {
    const put = await api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings: { startMonth: 4, endMonth: 11, dueDay: 10 }, rates: [{ categoryId: 'cat-senior', monthlyAmount: 15000 }, { categoryId: 'cat-junior', monthlyAmount: 8000 }] } });
    expect(put.status).toBe(200);
    expect(put.data.settings).toEqual({ startMonth: 4, endMonth: 11, dueDay: 10 });
    await api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings: { startMonth: 4, endMonth: 11, dueDay: 10 }, rates: [{ categoryId: 'cat-junior', monthlyAmount: null }] } });
    const { data } = await api(`/api/fees/config?seasonId=${S}`);
    expect(data.rates.find((r: any) => r.categoryId === 'cat-senior').monthlyAmount).toBe(15000);
    expect(data.rates.find((r: any) => r.categoryId === 'cat-junior').monthlyAmount).toBeNull();
  });

  it('rechaza datos inválidos', async () => {
    const bad = async (settings: any, rates: any[] = []) =>
      (await api('/api/fees/config', { method: 'PUT', json: { seasonId: S, settings, rates } })).status;
    expect(await bad({ startMonth: 11, endMonth: 4, dueDay: 5 })).toBe(400);
    expect(await bad({ startMonth: 3, endMonth: 12, dueDay: 0 })).toBe(400);
    expect(await bad({ startMonth: 3, endMonth: 12, dueDay: 29 })).toBe(400);
    expect(await bad({ startMonth: 3, endMonth: 12, dueDay: 5 }, [{ categoryId: 'cat-senior', monthlyAmount: -1 }])).toBe(400);
    expect(await bad({ startMonth: 3, endMonth: 12, dueDay: 5 }, [{ categoryId: 'cat-senior', monthlyAmount: 100.5 }])).toBe(400);
    const r = await api('/api/fees/config', { method: 'PUT', json: { seasonId: 'nope', settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, rates: [] } });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('temporada_invalida');
    expect((await api('/api/fees/config?seasonId=nope')).status).toBe(400);
  });

  it('monto diferenciado por jugador', async () => {
    const id = await createPlayer();
    const put = await api(`/api/players/${id}/fee-override`, { method: 'PUT', json: { seasonId: S, monthlyAmount: 10000, reason: 'hermanos' } });
    expect(put.status).toBe(204);
    const row = await (await import('cloudflare:test')).env.DB.prepare('SELECT monthly_amount, reason FROM player_fee_overrides WHERE player_id=?').bind(id).first<any>();
    expect(row).toEqual({ monthly_amount: 10000, reason: 'hermanos' });
    expect((await api(`/api/players/${id}/fee-override?seasonId=${S}`, { method: 'DELETE' })).status).toBe(204);
    const gone = await (await import('cloudflare:test')).env.DB.prepare('SELECT 1 FROM player_fee_overrides WHERE player_id=?').bind(id).first();
    expect(gone).toBeNull();
    expect((await api('/api/players/nope/fee-override', { method: 'PUT', json: { seasonId: S, monthlyAmount: 1, reason: null } })).status).toBe(404);
  });
});
