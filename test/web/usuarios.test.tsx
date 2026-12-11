import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Usuarios, { UsuarioForm } from '../../src/web/pages/Usuarios';
import { mockApi, renderAt } from './mock-api';

const cats = { items: [{ id: 'c1', name: 'Súper Senior', active: true }, { id: 'c2', name: 'Dorados', active: true }] };
const list = {
  items: [
    { id: 'a', name: 'Fran', rut: '11111111-1', phone: null, role: 'admin', categoryIds: [], active: true, lastLoginAt: null, hasPin: true, invitePending: false },
    { id: 'd', name: 'Rodrigo Díaz', rut: '22222222-2', phone: '+56976543210', role: 'dt', categoryIds: ['c1'], active: true, lastLoginAt: null, hasPin: false, invitePending: true },
  ],
  players: { total: 35, withAccess: 32 },
};

describe('Usuarios', () => {
  it('lista agrupada por perfil con el resumen de jugadores', async () => {
    mockApi({ 'GET /api/users': list, 'GET /api/categories': cats });
    renderAt('/usuarios', '/usuarios', <Usuarios />);
    expect(await screen.findByText('Rodrigo Díaz')).toBeInTheDocument();
    expect(screen.getByText('Cuerpo técnico')).toBeInTheDocument();
    expect(screen.getByText('Súper Senior')).toBeInTheDocument();
    expect(screen.getByText('DT · código enviado, aún no entra')).toBeInTheDocument();
    expect(screen.getByText('32 de 35 con acceso')).toBeInTheDocument();
  });

  it('nuevo DT: elige categoría y muestra el código con WhatsApp', async () => {
    const fetch = mockApi({ 'GET /api/categories': cats, 'POST /api/users': { id: 'n', code: '482913', name: 'Rodrigo Díaz', phone: '+56976543210' } });
    renderAt('/usuarios/nuevo', '/usuarios/nuevo', <UsuarioForm />);
    fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: 'Rodrigo Díaz' } });
    fireEvent.change(screen.getByLabelText('RUT (con esto entra)'), { target: { value: '13.456.789-0' } });
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '976543210' } });
    fireEvent.click(screen.getByRole('radio', { name: /^DT/ }));
    const save = screen.getByRole('button', { name: 'Guardar y crear código' });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Súper Senior' }));
    fireEvent.click(save);
    expect(await screen.findByText('482 913')).toBeInTheDocument();
    const wa = screen.getByRole('link', { name: 'Enviar por WhatsApp' });
    expect(wa.getAttribute('href')).toContain('https://wa.me/56976543210?text=');
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('Hola Rodrigo');
    const body = JSON.parse(String(fetch.mock.calls.find(([u]) => String(u).endsWith('/api/users'))![1]!.body));
    expect(body).toEqual({ name: 'Rodrigo Díaz', rut: '13.456.789-0', phone: '+56976543210', role: 'dt', categoryIds: ['c1'] });
  });
});
