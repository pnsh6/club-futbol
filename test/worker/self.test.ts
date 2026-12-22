import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { api, createPlayer, nextRut } from './helpers';

const DATA = { phone: '+56 9 87654321', emergencyName: 'Ana Soto', emergencyPhone: '+56 9 11112222', emergencyRelation: 'Pareja', email: 'luis@correo.cl', nickname: 'Lucho', joinedYear: 2021, position: 'DC' };
let mine = '';
let other = '';
const as = () => ({ role: 'jugador', player: mine });
const detail = async (id = mine) => (await api(`/api/players/${id}`)).data;

beforeAll(async () => {
  const r = await api('/api/debts', { method: 'POST', json: { year: 2026, amount: 30000, concepts: ['cuotas'], newPlayer: { rut: nextRut(), firstNames: 'Luis', lastNames: 'Soto Vera', birthDate: '1980-01-01' } } });
  mine = r.data.playerId;
  other = await createPlayer();
});

describe('el jugador completa sus datos', () => {
  it('quien se crea desde una deuda queda con el ingreso por confirmar', async () => {
    expect(await detail()).toMatchObject({ joinedEstimated: true, seniority: { text: 'Antigüedad por confirmar' } });
    expect((await detail(other)).joinedEstimated).toBe(false);
    const list = (await api('/api/players?ficha=incompleta')).data.items;
    expect(list.find((p: any) => p.id === mine).missing).toEqual(['telefono', 'emergencia', 'posicion', 'ingreso']);
  });
  it('solo la propia, y nadie más entra por esa vía', async () => {
    expect((await api(`/api/players/${other}/self`, { method: 'PUT', json: DATA, as: as() })).status).toBe(403);
    expect((await api(`/api/players/${mine}`, { method: 'PUT', json: DATA, as: as() })).status).toBe(403);
    expect((await api(`/api/players/${mine}/joined-on`, { method: 'PUT', json: { joinedOn: '2020-01-01' }, as: as() })).status).toBe(403);
    expect((await api(`/api/players/${mine}/proposal`, { method: 'POST', json: { accept: true }, as: as() })).status).toBe(403);
    expect((await api('/api/proposals', { as: as() })).status).toBe(403);
    expect((await api(`/api/players/${mine}/self`, { method: 'PUT', json: DATA })).status).toBe(403);
  });
  it('valida teléfonos y año', async () => {
    const put = (over: object) => api(`/api/players/${mine}/self`, { method: 'PUT', json: { ...DATA, ...over }, as: as() });
    expect((await put({ phone: '123' })).data).toMatchObject({ error: 'telefono_invalido', field: 'phone' });
    expect((await put({ emergencyPhone: DATA.phone })).data).toMatchObject({ error: 'telefono_repetido' });
    expect((await put({ emergencyName: ' ' })).status).toBe(400);
    expect((await put({ joinedYear: 2027 })).data.error).toBe('anio_invalido');
    expect((await put({ position: 'ZZ' })).data.error).toBe('posicion_invalida');
  });
  it('guarda sus datos sin tocar los del club; posición y año quedan como propuesta', async () => {
    const before = (await detail()).player;
    const r = await api(`/api/players/${mine}/self`, { method: 'PUT', json: { ...DATA, firstNames: 'Otro', rut: '1-9', birthDate: '2000-01-01', status: 'baja' }, as: as() });
    expect(r.status).toBe(200);
    const d = await detail();
    expect(d.player).toMatchObject({ phone: '+56987654321', emergencyName: 'Ana Soto', nickname: 'Lucho', firstNames: 'Luis', rut: before.rut, birthDate: '1980-01-01', status: 'activo', primaryPosition: null });
    expect(d).toMatchObject({ joinedEstimated: true, proposal: { joinedYear: 2021, position: 'DC' } });
    expect((await api('/api/proposals', { as: { role: 'secretario' } })).data.items).toEqual([expect.objectContaining({ playerId: mine, joinedYear: 2021, positionName: 'Delantero centro' })]);
    expect((await api(`/api/players/${mine}/proposal`, { method: 'POST', json: { accept: true }, as: { role: 'directorio' } })).status).toBe(403);
  });
  it('al aceptar pasa a la ficha, y el jugador ya no lo cambia', async () => {
    expect((await api(`/api/players/${mine}/proposal`, { method: 'POST', json: { accept: true }, as: { role: 'secretario' } })).status).toBe(200);
    expect(await detail()).toMatchObject({ joinedEstimated: false, proposal: null, player: { primaryPosition: 'DC' }, periods: [{ joinedOn: '2021-01-01' }] });
    await api(`/api/players/${mine}/self`, { method: 'PUT', json: { ...DATA, joinedYear: 2000, position: 'AR' }, as: as() });
    expect(await detail()).toMatchObject({ proposal: null, player: { primaryPosition: 'DC' }, periods: [{ joinedOn: '2021-01-01' }] });
    expect((await api('/api/players?ficha=incompleta')).data.items.some((p: any) => p.id === mine)).toBe(false);
  });
  it('el club corrige la fecha de ingreso', async () => {
    expect((await api(`/api/players/${mine}/joined-on`, { method: 'PUT', json: { joinedOn: '2030-01-01' } })).status).toBe(400);
    expect((await api(`/api/players/${mine}/joined-on`, { method: 'PUT', json: { joinedOn: '2019-03-10' }, as: { role: 'secretario' } })).status).toBe(200);
    expect((await detail()).periods[0].joinedOn).toBe('2019-03-10');
    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM player_proposals').first<{ n: number }>();
    expect(left!.n).toBe(0);
  });
});
