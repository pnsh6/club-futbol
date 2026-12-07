import { describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

describe('nómina', () => {
  it('lista habilitados de la categoría por dorsal, excluye bajas', async () => {
    const sub17 = (await api('/api/categories', { method: 'POST', json: { name: 'Sub-17', kind: 'serie' } })).data.id;
    const adulto = await createPlayer({ firstNames: 'Ana', lastNames: 'Zapata', leagueRegistrationNo: 'A-100' });
    const juvenil = await createPlayer({ firstNames: 'Beto', lastNames: 'Araya' });
    const baja = await createPlayer({ firstNames: 'Carlos', lastNames: 'Baja' });
    const put = (id: string, items: unknown[]) => api(`/api/players/${id}/enrollments`, { method: 'PUT', json: { seasonId: 'season-2027', items } });
    await put(adulto, [{ categoryId: 'cat-primera', role: 'principal', shirtNumber: 9 }]);
    await put(juvenil, [{ categoryId: sub17, role: 'principal', shirtNumber: 5 }, { categoryId: 'cat-primera', role: 'adicional', shirtNumber: 17 }]);
    await put(baja, [{ categoryId: 'cat-primera', role: 'principal', shirtNumber: 1 }]);
    await api(`/api/players/${baja}/status`, { method: 'POST', json: { status: 'baja', date: '2026-10-01', leaveReason: 'otro' } });

    const r = await api('/api/rosters?categoryId=cat-primera&seasonId=season-2027');
    expect(r.status).toBe(200);
    expect(r.data.category.name).toBe('Primera adulta');
    expect(r.data.season.name).toBe('2026');
    expect(r.data.rows.map((x: any) => [x.fullName, x.shirtNumber, x.role])).toEqual([
      ['Ana Zapata', 9, 'principal'],
      ['Beto Araya', 17, 'adicional'],
    ]);
    expect(r.data.rows[0].leagueRegistrationNo).toBe('A-100');
  });

  it('sin temporada usa la actual; categoría inexistente → 404', async () => {
    expect((await api('/api/rosters?categoryId=cat-primera')).data.season.name).toBe('2026');
    expect((await api('/api/rosters?categoryId=nope')).status).toBe(404);
  });
});
