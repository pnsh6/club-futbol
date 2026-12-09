import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import JugadorForm from '../../src/web/pages/JugadorForm';
import { POSITIONS, mockApi, renderAt } from './mock-api';
import { todayInChile } from '../../src/shared/dates';

const catalog = {
  'GET /api/positions': { items: POSITIONS },
  'GET /api/categories': { items: [
    { id: 'cat-primera', name: 'Primera adulta', kind: 'adulta', active: true },
    { id: 'sub17', name: 'Sub-17', kind: 'serie', active: true },
  ] },
  'GET /api/seasons': { items: [{ id: 'season-2027', name: '2027', isCurrent: true }] },
};

async function fillBasics(birth = '1998-04-10') {
  await userEvent.type(screen.getByLabelText('RUT *'), '123456785');
  await userEvent.type(screen.getByLabelText('Nombres *'), 'Juan');
  await userEvent.type(screen.getByLabelText('Apellidos *'), 'Pérez');
  fireEvent.change(screen.getByLabelText('Fecha de nacimiento *'), { target: { value: birth } });
  fireEvent.change(screen.getByLabelText('Fecha de ingreso al club *'), { target: { value: '2024-03-01' } });
}

describe('formulario de jugador', () => {
  it('menor de edad exige apoderado', async () => {
    mockApi(catalog);
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    await fillBasics('2012-05-05');
    expect(screen.getByRole('heading', { name: /Apoderados \(obligatorio\)/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Agrega al menos un apoderado')).toBeInTheDocument();
  });

  it('RUT inválido al salir del campo', async () => {
    mockApi(catalog);
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    const rut = await screen.findByLabelText('RUT *');
    await userEvent.type(rut, '12.345.678-4');
    fireEvent.blur(rut);
    expect(await screen.findByText('RUT inválido')).toBeInTheDocument();
  });

  it('salud simplificada: sin grupo sanguíneo, seguro solo sí/no y sin consentimiento de salud', async () => {
    mockApi(catalog);
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    expect(screen.queryByLabelText('Grupo sanguíneo')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Alergias y condiciones')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Tiene seguro'));
    expect(screen.queryByLabelText('Compañía de seguro')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('N° de póliza')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Contacto de emergencia')).toBeInTheDocument();
    expect(screen.queryByText(/datos de salud/)).not.toBeInTheDocument();
  });

  it('apoderados solo aparece para menores de 18', async () => {
    mockApi(catalog);
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    await fillBasics('1998-04-10');
    expect(screen.queryByRole('heading', { name: /Apoderados/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Fecha de nacimiento *'), { target: { value: '2012-05-05' } });
    expect(screen.getByRole('heading', { name: /Apoderados/ })).toBeInTheDocument();
  });

  it('consentimiento: firmado por y fecha vienen prellenados', async () => {
    const fetch = mockApi({ ...catalog, 'POST /api/players': { id: 'new1' } });
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    await fillBasics();
    expect(screen.getByLabelText('Firmado por')).toHaveValue('Juan Pérez');
    expect(screen.getByLabelText('Fecha')).toHaveValue(todayInChile());
    await userEvent.click(screen.getByLabelText('Autoriza el uso de su imagen'));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(fetch.mock.calls.some((c) => (c[1] as RequestInit)?.method === 'POST')).toBe(true));
    const post = fetch.mock.calls.find((c) => (c[1] as RequestInit)?.method === 'POST')!;
    expect(JSON.parse((post[1] as RequestInit).body as string)).toMatchObject({ consentImage: true, consentSignedBy: 'Juan Pérez', consentDate: todayInChile() });
  });

  it('una categoría no puede ser principal y adicional a la vez', async () => {
    mockApi(catalog);
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    await fillBasics();
    await userEvent.click(screen.getByRole('radio', { name: 'Sub-17' }));
    expect(screen.queryByRole('checkbox', { name: 'Sub-17' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Primera adulta' })).toBeInTheDocument();
  });

  it('guarda: crea el jugador y luego sus categorías', async () => {
    const fetch = mockApi({ ...catalog, 'POST /api/players': { id: 'new1' }, 'PUT /api/players/:id/enrollments': { ok: true } });
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    await fillBasics();
    await userEvent.click(screen.getByRole('button', { name: 'Delantero centro: sin marcar' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Primera adulta' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sub-17' }));
    await userEvent.type(screen.getByLabelText('Instagram'), '@juan.perez');
    await userEvent.type(screen.getByLabelText('Profesión u oficio'), 'Gásfiter');
    await userEvent.type(screen.getByLabelText('Apodo'), 'Manu');
    await userEvent.type(screen.getByLabelText('Teléfono'), '912345678');
    expect(screen.getByLabelText('RUT *')).toHaveValue('12.345.678-5');
    expect(screen.getByLabelText('Teléfono')).toHaveValue('+56 9 12345678');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByText('otra página')).toBeInTheDocument());
    const calls = fetch.mock.calls.map((c) => `${(c[1] as RequestInit)?.method ?? 'GET'} ${String(c[0])}`);
    const post = calls.indexOf('POST /api/players');
    const put = calls.indexOf('PUT /api/players/new1/enrollments');
    expect(post).toBeGreaterThan(-1);
    expect(put).toBeGreaterThan(post);
    const body = JSON.parse((fetch.mock.calls[post][1] as RequestInit).body as string);
    expect(body).toMatchObject({ rut: '12.345.678-5', primaryPosition: 'DC', joinedOn: '2024-03-01', instagram: '@juan.perez', profession: 'Gásfiter', nickname: 'Manu', phone: '+56912345678' });
    const enr = JSON.parse((fetch.mock.calls[put][1] as RequestInit).body as string);
    expect(enr).toEqual({ seasonId: 'season-2027', items: [
      { categoryId: 'cat-primera', role: 'principal', shirtNumber: null },
      { categoryId: 'sub17', role: 'adicional', shirtNumber: null },
    ] });
  });
});

describe('fallos al guardar un jugador nuevo', () => {
  it('si fallan las categorías tras crear, pasa a editar el jugador creado (no reintenta crear)', async () => {
    const fetch = mockApi({ ...catalog, 'POST /api/players': { id: 'new1' }, 'PUT /api/players/:id/enrollments': () => ({ __status: 400, error: 'datos_invalidos' }) });
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    await fillBasics();
    await userEvent.click(screen.getByRole('radio', { name: 'Primera adulta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByText('otra página')).toBeInTheDocument());
    expect(fetch.mock.calls.filter((c) => (c[1] as RequestInit)?.method === 'POST' && String(c[0]) === '/api/players')).toHaveLength(1);
  });

  it('dorsal inválido o foto muy grande se detectan antes de guardar', async () => {
    const fetch = mockApi({ ...catalog, 'POST /api/players': { id: 'new1' } });
    renderAt('/jugadores/nuevo', '/jugadores/nuevo', <JugadorForm />);
    await screen.findByLabelText('RUT *');
    await fillBasics();
    await userEvent.click(screen.getByRole('radio', { name: 'Primera adulta' }));
    fireEvent.change(screen.getByLabelText('N° de camiseta en Primera adulta'), { target: { value: '7.5' } });
    const big = new File([new Uint8Array(6 * 1024 * 1024)], 'foto.jpg', { type: 'image/jpeg' });
    await userEvent.upload(screen.getByLabelText('Foto'), big);
    await userEvent.type(screen.getByLabelText('Instagram'), 'juan perez');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('El N° de camiseta debe ser un número entero entre 0 y 999')).toBeInTheDocument();
    expect(screen.getByText('La foto no puede superar 5 MB')).toBeInTheDocument();
    expect(screen.getByText('Usuario de Instagram no válido')).toBeInTheDocument();
    expect(fetch.mock.calls.some((c) => (c[1] as RequestInit)?.method === 'POST')).toBe(false);
  });
});
