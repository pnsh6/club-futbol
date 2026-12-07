import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

let sub17 = '';
let past = '';
const PRIMERA = 'cat-primera';
const CURRENT = 'season-2027';
const put = (id: string, json: unknown) => api(`/api/players/${id}/enrollments`, { method: 'PUT', json });

beforeAll(async () => {
  sub17 = (await api('/api/categories', { method: 'POST', json: { name: 'Sub-17', kind: 'serie' } })).data.id;
  past = (await api('/api/seasons', { method: 'POST', json: { name: '2025' } })).data.id;
});

describe('categorías del jugador', () => {
  it('juvenil con principal y adicional', async () => {
    const id = await createPlayer();
    const r = await put(id, { seasonId: CURRENT, items: [
      { categoryId: sub17, role: 'principal', shirtNumber: 17 },
      { categoryId: PRIMERA, role: 'adicional', shirtNumber: 21 },
    ] });
    expect(r.status).toBe(200);
    const g = await api(`/api/players/${id}`);
    expect(g.data.enrollments.current).toHaveLength(2);
    expect(g.data.enrollments.current.filter((e: any) => e.role === 'principal')).toEqual([
      expect.objectContaining({ categoryName: 'Sub-17', seasonName: '2026', shirtNumber: 17 }),
    ]);
  });

  it('exige exactamente una principal cuando hay categorías', async () => {
    const id = await createPlayer();
    const two = await put(id, { seasonId: CURRENT, items: [{ categoryId: sub17, role: 'principal' }, { categoryId: PRIMERA, role: 'principal' }] });
    expect(two.status).toBe(400);
    expect(two.data.error).toBe('una_principal');
    const none = await put(id, { seasonId: CURRENT, items: [{ categoryId: sub17, role: 'adicional' }] });
    expect(none.status).toBe(400);
    expect(none.data.error).toBe('una_principal');
    const empty = await put(id, { seasonId: CURRENT, items: [] });
    expect(empty.status).toBe(200);
  });

  it('cambiar la principal reemplaza sin chocar', async () => {
    const id = await createPlayer();
    await put(id, { seasonId: CURRENT, items: [{ categoryId: sub17, role: 'principal' }, { categoryId: PRIMERA, role: 'adicional' }] });
    const r = await put(id, { seasonId: CURRENT, items: [{ categoryId: PRIMERA, role: 'principal' }, { categoryId: sub17, role: 'adicional' }] });
    expect(r.status).toBe(200);
    const g = await api(`/api/players/${id}`);
    expect(g.data.enrollments.current.find((e: any) => e.role === 'principal').categoryName).toBe('Primera adulta');
  });

  it('categoría repetida o inexistente → 400', async () => {
    const id = await createPlayer();
    const dup = await put(id, { seasonId: CURRENT, items: [{ categoryId: sub17, role: 'principal' }, { categoryId: sub17, role: 'adicional' }] });
    expect(dup.status).toBe(400);
    const bad = await put(id, { seasonId: CURRENT, items: [{ categoryId: 'nope', role: 'principal' }] });
    expect(bad.status).toBe(400);
  });

  it('temporadas pasadas van al historial', async () => {
    const id = await createPlayer();
    await put(id, { seasonId: past, items: [{ categoryId: sub17, role: 'principal' }] });
    await put(id, { seasonId: CURRENT, items: [{ categoryId: PRIMERA, role: 'principal' }] });
    const g = await api(`/api/players/${id}`);
    expect(g.data.enrollments.current.map((e: any) => e.categoryName)).toEqual(['Primera adulta']);
    expect(g.data.enrollments.history).toEqual([
      expect.objectContaining({ seasonName: '2025', items: [expect.objectContaining({ categoryName: 'Sub-17' })] }),
    ]);
  });
});
