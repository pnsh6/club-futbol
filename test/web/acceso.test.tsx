import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Me } from '../../src/shared/access';
import { AuthGate, WithMe, pageAllowed } from '../../src/web/auth';
import { ClubHeader } from '../../src/web/components/ClubHeader';
import { mockApi } from './mock-api';

const me = (role: Me['role'], extra: Partial<Me> = {}): Me => ({ id: 'u', name: 'Rodrigo Díaz', role, categoryIds: null, playerId: null, ...extra });
const header = (m: Me, path = '/plantel') => render(<MemoryRouter initialEntries={[path]}><WithMe me={m}><ClubHeader /></WithMe></MemoryRouter>);

describe('ingreso', () => {
  it('sin sesión muestra el ingreso; con código pide crear la clave y luego entra', async () => {
    let logged = false;
    const fetch = mockApi({
      'GET /api/me': () => (logged ? { me: me('secretario'), needsPin: false } : { __status: 401, error: 'no_autorizado' }),
      'POST /api/auth/login': () => ({ needsPin: true, me: me('secretario') }),
      'POST /api/auth/pin': (_u: URL, init: RequestInit) => {
        const b = JSON.parse(String(init.body));
        if (b.pin === '1234') return { __status: 400, error: 'clave_facil' };
        logged = true;
        return { me: me('secretario') };
      },
    });
    render(<MemoryRouter><AuthGate><p>la app</p></AuthGate></MemoryRouter>);
    fireEvent.change(await screen.findByLabelText('RUT'), { target: { value: '123456785' } });
    expect(screen.getByLabelText('RUT')).toHaveValue('12.345.678-5');
    fireEvent.change(screen.getByLabelText('Clave'), { target: { value: '482913' } });
    expect(screen.getByLabelText('Código de 6 números')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Hola, Rodrigo')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tu clave'), { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('Repítela'), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('muy fácil');
    fireEvent.change(screen.getByLabelText('Tu clave'), { target: { value: '4829' } });
    fireEvent.change(screen.getByLabelText('Repítela'), { target: { value: '4829' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }));
    expect(await screen.findByText('la app')).toBeInTheDocument();
    const login = fetch.mock.calls.find(([u]) => String(u).includes('/api/auth/login'))!;
    expect(JSON.parse(String(login[1]!.body))).toEqual({ rut: '12.345.678-5', secret: '482913', remember: true });
  });

  it('clave incorrecta muestra el error', async () => {
    mockApi({
      'GET /api/me': { __status: 401, error: 'no_autorizado' },
      'POST /api/auth/login': { __status: 401, error: 'credenciales' },
    });
    render(<MemoryRouter><AuthGate><p>la app</p></AuthGate></MemoryRouter>);
    fireEvent.change(await screen.findByLabelText('RUT'), { target: { value: '12.345.678-5' } });
    fireEvent.change(screen.getByLabelText('Clave'), { target: { value: '4829' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('RUT o clave incorrectos');
  });

  it('con sesión entra directo', async () => {
    mockApi({ 'GET /api/me': { me: me('admin'), needsPin: false } });
    render(<MemoryRouter><AuthGate><p>la app</p></AuthGate></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('la app')).toBeInTheDocument());
  });
});

describe('menú por perfil', () => {
  it('super usuario: 3 áreas y Usuarios en su menú personal', async () => {
    header(me('admin'));
    expect(screen.getByRole('navigation', { name: 'Secciones' }).querySelectorAll('a')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Configuración' })).toHaveAttribute('href', '/configuracion');
    fireEvent.click(screen.getByRole('button', { name: /Menú de/ }));
    expect(screen.getByRole('link', { name: /Usuarios y accesos/ })).toHaveAttribute('href', '/usuarios');
    expect(screen.getByRole('button', { name: /Cambiar mi clave/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Salir/ })).toBeInTheDocument();
  });
  it('secretario: Plantel y Deportivo, sin Usuarios', () => {
    header(me('secretario'));
    const nav = screen.getByRole('navigation', { name: 'Secciones' });
    expect(nav).toHaveTextContent('Plantel');
    expect(nav).toHaveTextContent('Deportivo');
    expect(nav).not.toHaveTextContent('Finanzas');
    fireEvent.click(screen.getByRole('button', { name: /Menú de/ }));
    expect(screen.queryByRole('link', { name: /Usuarios/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Cambiar mi clave/ })).toBeInTheDocument();
  });
  it('contador: solo Finanzas', () => {
    header(me('contador'), '/finanzas');
    expect(screen.getByRole('navigation', { name: 'Secciones' }).querySelectorAll('a')).toHaveLength(2);
    expect(pageAllowed('contador', '/configuracion/cuotas')).toBe(true);
    expect(pageAllowed('contador', '/configuracion/categorias')).toBe(false);
    expect(pageAllowed('contador', '/configuracion/liga')).toBe(false);
    expect(screen.getByRole('navigation', { name: 'Finanzas' })).toHaveTextContent('Caja');
  });
  it('DT: sin menú de áreas', () => {
    header(me('dt', { categoryIds: ['c1'] }), '/deportivo/entrenador');
    expect(screen.queryByRole('link', { name: 'Finanzas' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Secciones' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Mi plantel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menú de Rodrigo Díaz' })).toBeInTheDocument();
  });
  it('jugador: Club y Mi perfil', () => {
    header(me('jugador', { playerId: 'p1', categoryIds: ['c1'] }), '/club');
    expect(screen.getByRole('link', { name: 'Club' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mi perfil' })).toBeInTheDocument();
  });
});

describe('páginas permitidas', () => {
  it('cada perfil solo abre lo suyo', () => {
    expect(pageAllowed('dt', '/deportivo/entrenador/partidos/x/planificar')).toBe(true);
    expect(pageAllowed('pf', '/deportivo/entrenador/partidos/x/planificar')).toBe(false);
    expect(pageAllowed('dt', '/')).toBe(false);
    expect(pageAllowed('contador', '/finanzas/caja')).toBe(true);
    expect(pageAllowed('contador', '/')).toBe(true);
    expect(pageAllowed('contador', '/plantel')).toBe(false);
    expect(pageAllowed('directorio', '/')).toBe(true);
    expect(pageAllowed('secretario', '/finanzas')).toBe(false);
    expect(pageAllowed('secretario', '/usuarios')).toBe(false);
    expect(pageAllowed('secretario', '/deportivo/configuracion')).toBe(false);
    expect(pageAllowed('directorio', '/jugadores/nuevo')).toBe(false);
    expect(pageAllowed('directorio', '/jugadores/x')).toBe(true);
    expect(pageAllowed('jugador', '/mi-perfil')).toBe(true);
    expect(pageAllowed('jugador', '/')).toBe(false);
  });
});
