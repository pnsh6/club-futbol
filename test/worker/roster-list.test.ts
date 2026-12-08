import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

let juan = '', pedro = '', baja = '', sub17 = '';

beforeAll(async () => {
  sub17 = (await api('/api/categories', { method: 'POST', json: { name: 'Sub-17', kind: 'serie' } })).data.id;
  juan = await createPlayer({ firstNames: 'Juan', lastNames: 'Pérez', rut: '12.345.678-5' });
  pedro = await createPlayer({ firstNames: 'Pedro', lastNames: 'Álvarez' });
  baja = await createPlayer({ firstNames: 'Luis', lastNames: 'Zúñiga' });
  await api(`/api/players/${baja}/status`, { method: 'POST', json: { status: 'baja', date: '2026-06-01', leaveReason: 'retiro' } });
  await api(`/api/players/${pedro}/enrollments`, { method: 'PUT', json: { seasonId: 'season-2027', items: [{ categoryId: sub17, role: 'principal' }] } });
  await api(`/api/players/${juan}/enrollments`, { method: 'PUT', json: { seasonId: 'season-2027', items: [{ categoryId: 'cat-primera', role: 'principal' }, { categoryId: sub17, role: 'adicional' }] } });
});

const list = async (qs = '') => (await api(`/api/players${qs}`)).data.items as any[];

describe('lista del plantel', () => {
  it('ordena por apellido y excluye bajas por defecto', async () => {
    const items = await list();
    expect(items.map((i) => i.fullName)).toEqual(['Pedro Álvarez', 'Juan Pérez']);
  });
  it("status=todos incluye a los dados de baja", async () => {
    expect((await list('?status=todos')).map((i) => i.fullName)).toEqual(['Pedro Álvarez', 'Juan Pérez', 'Luis Zúñiga']);
  });
  it('busca sin tildes ni mayúsculas, y por RUT', async () => {
    expect((await list('?q=perez')).map((i) => i.id)).toEqual([juan]);
    expect((await list('?q=ALVAREZ')).map((i) => i.id)).toEqual([pedro]);
    expect((await list('?q=12345678')).map((i) => i.id)).toEqual([juan]);
    expect((await list('?q=12.345.678')).map((i) => i.id)).toEqual([juan]);
  });
  it('filtra por categoría (principal o adicional) en la temporada actual', async () => {
    expect((await list(`?categoryId=${sub17}`)).map((i) => i.id).sort()).toEqual([juan, pedro].sort());
    expect((await list('?categoryId=cat-primera')).map((i) => i.id)).toEqual([juan]);
  });
  it('filtra por estado', async () => {
    expect((await list('?status=baja')).map((i) => i.id)).toEqual([baja]);
  });
  it('muestra categorías, edad y cuotas sin información', async () => {
    const j = (await list('?q=perez'))[0];
    expect(j.categories).toEqual([{ name: 'Primera adulta', role: 'principal' }, { name: 'Sub-17', role: 'adicional' }]);
    expect(j.age).toBe(28);
    expect(j.fee).toEqual({ status: 'sin_informacion' });
    expect(j.docsAlert).toBeNull();
    expect(await list('?fee=atrasado')).toEqual([]);
    expect((await list('?fee=sin_informacion')).length).toBe(2);
  });
});
