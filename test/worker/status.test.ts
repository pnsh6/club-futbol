import { describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const status = (id: string, json: unknown) => api(`/api/players/${id}/status`, { method: 'POST', json });

describe('estado y períodos', () => {
  it('baja cierra el período y reingreso abre uno nuevo', async () => {
    const id = await createPlayer({ joinedOn: '2020-01-15' });
    const b = await status(id, { status: 'baja', date: '2022-03-10', leaveReason: 'traspaso' });
    expect(b.status).toBe(200);
    let g = await api(`/api/players/${id}`);
    expect(g.data.player.status).toBe('baja');
    expect(g.data.periods).toEqual([expect.objectContaining({ joinedOn: '2020-01-15', leftOn: '2022-03-10', leaveReason: 'traspaso' })]);

    const r = await status(id, { status: 'activo', date: '2024-05-01' });
    expect(r.status).toBe(200);
    g = await api(`/api/players/${id}`, { today: '2026-12-07' });
    expect(g.data.periods).toHaveLength(2);
    expect(g.data.periods.filter((p: any) => p.leftOn === null)).toHaveLength(1);
    expect(g.data.seniority.text).toBe('4 años y 8 meses en el club, en 2 períodos');

    await status(id, { status: 'activo', date: '2024-06-01' });
    g = await api(`/api/players/${id}`);
    expect(g.data.periods).toHaveLength(2);
  });

  it('baja sin motivo → 400', async () => {
    const id = await createPlayer();
    const r = await status(id, { status: 'baja', date: '2026-01-01' });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('motivo_requerido');
  });

  it('baja con fecha anterior al ingreso → 400', async () => {
    const id = await createPlayer({ joinedOn: '2024-03-01' });
    const r = await status(id, { status: 'baja', date: '2024-01-01', leaveReason: 'retiro' });
    expect(r.status).toBe(400);
  });

  it('lesionado → activo no toca períodos y guarda nota', async () => {
    const id = await createPlayer();
    await status(id, { status: 'lesionado', date: '2026-11-01', note: 'Esguince' });
    let g = await api(`/api/players/${id}`);
    expect(g.data.player.status).toBe('lesionado');
    expect(g.data.player.statusNote).toBe('Esguince');
    await status(id, { status: 'activo', date: '2026-11-20' });
    g = await api(`/api/players/${id}`);
    expect(g.data.player.status).toBe('activo');
    expect(g.data.periods).toHaveLength(1);
  });
});
