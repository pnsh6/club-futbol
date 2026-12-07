import { describe, expect, it } from 'vitest';
import { api, nextRut } from './helpers';

const row = (over: Record<string, unknown> = {}) => ({
  rut: nextRut(), firstNames: 'Nuevo', lastNames: 'Jugador', birthDate: '1995-05-05', joinedOn: '2023-01-10', primaryPosition: 'DC', ...over,
});
const count = async () => (await api('/api/players')).data.items.length;

describe('importación', () => {
  it('dryRun no inserta; luego inserta las 3', async () => {
    const rows = [row(), row(), row()];
    const dry = await api('/api/import?dryRun=1', { method: 'POST', json: { rows } });
    expect(dry.data).toEqual({ ok: true, errors: [], created: 0 });
    expect(await count()).toBe(0);
    const real = await api('/api/import?dryRun=0', { method: 'POST', json: { rows } });
    expect(real.data).toEqual({ ok: true, errors: [], created: 3 });
    expect(await count()).toBe(3);
  });

  it('errores por fila y nada se inserta', async () => {
    const before = await count();
    const first = row();
    const r = await api('/api/import?dryRun=0', { method: 'POST', json: { rows: [first, row({ rut: '12.345.678-4' }), row({ rut: first.rut })] } });
    expect(r.data.ok).toBe(false);
    expect(r.data.created).toBe(0);
    expect(r.data.errors).toEqual(expect.arrayContaining([
      { row: 2, field: 'rut', error: 'rut_invalido' },
      { row: 3, field: 'rut', error: 'rut_duplicado' },
    ]));
    expect(await count()).toBe(before);
  });

  it('menor sin apoderado y RUT existente en la base', async () => {
    const existing = row();
    await api('/api/import?dryRun=0', { method: 'POST', json: { rows: [existing] } });
    const r = await api('/api/import?dryRun=1', { method: 'POST', json: { rows: [row({ birthDate: '2012-01-01' }), row({ rut: existing.rut })] } });
    expect(r.data.errors).toEqual([
      { row: 1, field: 'guardians', error: 'apoderado_requerido' },
      { row: 2, field: 'rut', error: 'rut_duplicado' },
    ]);
  });

  it('menor con apoderado se importa con su apoderado', async () => {
    const r = await api('/api/import?dryRun=0', { method: 'POST', json: { rows: [row({ birthDate: '2012-01-01', firstNames: 'Menor', guardianName: 'Papá', guardianPhone: '+5691234', guardianRelation: 'Padre' })] } });
    expect(r.data.created).toBe(1);
    const id = (await api('/api/players?q=menor')).data.items[0].id;
    expect((await api(`/api/players/${id}`)).data.guardians).toEqual([expect.objectContaining({ name: 'Papá', relation: 'Padre' })]);
  });

  it('fila con campos faltantes informa el campo', async () => {
    const r = await api('/api/import?dryRun=1', { method: 'POST', json: { rows: [row({ lastNames: '' })] } });
    expect(r.data.errors).toEqual([{ row: 1, field: 'lastNames', error: 'requerido' }]);
  });
});

it('informa el número de fila del Excel cuando viene sourceRow', async () => {
  const r = await api('/api/import?dryRun=1', { method: 'POST', json: { rows: [row({ sourceRow: 2 }), row({ rut: 'malo', sourceRow: 5 })] } });
  expect(r.data.errors).toEqual([{ row: 5, field: 'rut', error: 'rut_invalido' }]);
});
