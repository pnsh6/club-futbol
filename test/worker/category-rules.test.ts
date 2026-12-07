import { describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

// Temporada actual: 2026 → con edad base 28, corte = nacidos en 1998 (excepción 1999, antigüedad 2000).
const SEASON = 'season-2027';
let n = 0;
async function category(rule: Record<string, unknown>) {
  const r = await api('/api/categories', { method: 'POST', json: { name: `Regla ${++n}`, kind: 'adulta', ...rule } });
  expect(r.status).toBe(201);
  return r.data.id as string;
}
const enroll = (playerId: string, categoryId: string) =>
  api(`/api/players/${playerId}/enrollments`, { method: 'PUT', json: { seasonId: SEASON, items: [{ categoryId, role: 'principal' }] } });

describe('reglas de categorías', () => {
  it('la API devuelve la regla de cada categoría sembrada', async () => {
    const r = await api('/api/categories');
    const senior = r.data.items.find((c: any) => c.id === 'cat-senior');
    expect(senior).toMatchObject({ minAge: 28, exceptionSlots: 3, senioritySlots: 1, seniorityYears: 3, maxPlayers: 30 });
  });

  it('rechaza un jugador que no cumple la edad', async () => {
    const cat = await category({ minAge: 28, exceptionSlots: 3, senioritySlots: 1 });
    const p = await createPlayer({ birthDate: '2005-01-01' });
    const r = await enroll(p, cat);
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('categoria_no_permitida');
  });

  it('máximo 3 por excepción, de ellos 1 por antigüedad', async () => {
    const cat = await category({ minAge: 28, exceptionSlots: 3, senioritySlots: 1 });
    const antiguo = await createPlayer({ birthDate: '2000-05-05', joinedOn: '2023-01-01' });
    expect((await enroll(antiguo, cat)).status).toBe(200);
    const otroAntiguo = await createPlayer({ birthDate: '2000-06-06', joinedOn: '2020-01-01' });
    const r1 = await enroll(otroAntiguo, cat);
    expect(r1.status).toBe(409);
    expect(r1.data.error).toBe('cupo_antiguedad_lleno');
    const reciente = await createPlayer({ birthDate: '2000-07-07', joinedOn: '2025-01-01' });
    expect((await enroll(reciente, cat)).data.error).toBe('categoria_no_permitida');
    for (const d of ['1999-01-01', '1999-02-02']) expect((await enroll(await createPlayer({ birthDate: d }), cat)).status).toBe(200);
    const cuarto = await createPlayer({ birthDate: '1999-03-03' });
    const r2 = await enroll(cuarto, cat);
    expect(r2.status).toBe(409);
    expect(r2.data.error).toBe('cupo_excepcion_lleno');
    // Volver a guardar al mismo jugador no lo cuenta dos veces
    expect((await enroll(antiguo, cat)).status).toBe(200);
    // Uno por edad base sigue entrando
    expect((await enroll(await createPlayer({ birthDate: '1990-01-01' }), cat)).status).toBe(200);
  });

  it('respeta el máximo de inscritos', async () => {
    const cat = await category({ minAge: 50, maxPlayers: 1 });
    expect((await enroll(await createPlayer({ birthDate: '1970-01-01' }), cat)).status).toBe(200);
    const r = await enroll(await createPlayer({ birthDate: '1971-01-01' }), cat);
    expect(r.status).toBe(409);
    expect(r.data.error).toBe('cupo_lleno');
  });

  it('informa el uso de cupos por categoría, sin contar al jugador indicado', async () => {
    const cat = await category({ minAge: 28, exceptionSlots: 3, senioritySlots: 1, maxPlayers: 30 });
    const a = await createPlayer({ birthDate: '1990-01-01' });
    const b = await createPlayer({ birthDate: '1999-01-01' });
    await enroll(a, cat);
    await enroll(b, cat);
    const u = await api(`/api/categories/usage?seasonId=${SEASON}`);
    expect(u.data.items[cat]).toEqual({ total: 2, exceptions: 1, seniority: 0 });
    const u2 = await api(`/api/categories/usage?seasonId=${SEASON}&excludePlayerId=${b}`);
    expect(u2.data.items[cat]).toEqual({ total: 1, exceptions: 0, seniority: 0 });
  });
});
