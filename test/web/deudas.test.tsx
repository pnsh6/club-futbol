import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Deudas, NuevaDeuda } from '../../src/web/pages/Deudas';
import { FinanzasJugador, FinanzasJugadores } from '../../src/web/pages/Finanzas';
import MiPerfil from '../../src/web/pages/jugador/MiPerfil';
import { WithMe } from '../../src/web/auth';
import { POSITIONS, mockApi, renderAt } from './mock-api';

const SEASONS = { items: [{ id: 'season-2027', name: '2027', isCurrent: true }] };
const debt = (over: Record<string, unknown> = {}) => ({
  id: 'd1', playerId: 'p1', year: 2026, amount: 60000, concepts: ['cuotas'], detail: 'Cuotas sep a dic 2026', dueOn: '2027-05-05',
  paid: 0, waived: 0, waivedReason: null, balance: 60000, overdue: false, payments: [], ...over,
});
const item = (id: string, fullName: string, fee: any) => ({
  id, fullName, shortName: fullName, rut: '1-9', age: 30, primaryPosition: null, status: 'activo', categories: [{ name: 'Senior', role: 'principal' }], fee, docsAlert: null, photoUrl: null,
});
const playerDetail = () => ({
  player: { id: 'p1', firstNames: 'Gonzalo', lastNames: 'Núñez Pino', rut: '152345678', age: 41, primaryPosition: 'DC', phone: '+56912345678', birthDate: '1985-02-02', hasInsurance: false },
  enrollments: { current: [{ categoryName: 'Súper Senior', role: 'principal', shirtNumber: 10 }], history: [] },
  documents: [], seniority: { text: '1 año' }, fee: { status: 'al_dia', amountDue: 0, oldDebt: { year: 2026, balance: 60000, dueOn: '2027-05-05', overdue: false } },
});

it('Finanzas › Jugadores: recuadro de deudas y chip aparte de las cuotas', async () => {
  mockApi({
    'GET /api/seasons': SEASONS,
    'GET /api/debts': { year: 2026, summary: { total: 150000, paid: 0, waived: 0, pending: 150000, owing: 2 }, items: [{}, {}] },
    'GET /api/categories': { items: [] },
    'GET /api/players': { items: [item('p1', 'Gonzalo Núñez', { status: 'al_dia', amountDue: 0, oldDebt: { year: 2026, balance: 60000, dueOn: null, overdue: false } })] },
  });
  renderAt('/finanzas/jugadores', '/finanzas/jugadores', <FinanzasJugadores />);
  const box = await screen.findByRole('link', { name: /Deudas 2026/ });
  expect(box).toHaveAttribute('href', '/finanzas/deudas');
  expect(box).toHaveTextContent('2 personas deben · $150.000 por cobrar');
  const list = await screen.findByRole('list', { name: 'Jugadores' });
  expect(within(list).getByText('Debe 2026 $60.000')).toBeInTheDocument();
  expect(within(list).getByText('Cuotas al día')).toBeInTheDocument();
});

const LIST = (u: URL) => ({
  year: Number(u.searchParams.get('year')),
  summary: { total: 0, paid: 0, waived: 0, pending: 0, owing: 0 },
  items: [
    { ...debt({ id: 'd2', playerId: 'p2', amount: 90000, balance: 90000, concepts: ['cuotas', 'indumentaria'], detail: null, dueOn: '2027-04-05', overdue: true }), fullName: 'Luis Soto Vera', shortName: 'Luis Soto', rut: '15357433-2', lastPaidOn: null, categoryId: 'c-dor', categoryName: 'Dorados' },
    { ...debt({ id: 'd4', playerId: 'p4', amount: 30000, balance: 30000 }), fullName: 'Ana Rojas', shortName: 'Ana Rojas', rut: '1-9', lastPaidOn: null, categoryId: 'c-ss', categoryName: 'Súper senior' },
    { ...debt({ id: 'd3', playerId: 'p3', amount: 15000, paid: 15000, balance: 0 }), fullName: 'Juan Pérez', shortName: 'Juan Pérez', rut: '1-9', lastPaidOn: '2027-01-03', categoryId: null, categoryName: null },
  ],
});

it('lista de deudas del año con resumen', async () => {
  mockApi({ 'GET /api/seasons': SEASONS, 'GET /api/debts': LIST });
  renderAt('/finanzas/deudas', '/finanzas/deudas', <Deudas />);
  expect(await screen.findByRole('heading', { name: 'Deudas 2026' })).toBeInTheDocument();
  expect(screen.getByText(/Cobrado \$15\.000 de \$135\.000/)).toBeInTheDocument();
  const list = screen.getByRole('list', { name: 'Deudas 2026' });
  const luis = within(list).getByRole('link', { name: /Luis Soto/ });
  expect(luis).toHaveAttribute('href', '/finanzas/jugadores/p2');
  expect(luis).toHaveTextContent('Cuotas y indumentaria · plazo 05/04');
  expect(luis).toHaveTextContent('Plazo vencido');
  expect(within(luis).getByText('Dorados')).toHaveClass('chip');
  expect(within(within(list).getByRole('link', { name: /Juan Pérez/ })).getByText('Sin categoría')).toHaveClass('chip');
  expect(within(list).getByRole('link', { name: /Juan Pérez/ })).toHaveTextContent('Pagada el 03/01/2027');
  expect(screen.getByRole('link', { name: '+ Registrar deuda' })).toHaveAttribute('href', '/finanzas/deudas/nueva');
});

it('filtra por serie y ordena de mayor a menor deuda', async () => {
  mockApi({ 'GET /api/seasons': SEASONS, 'GET /api/debts': LIST });
  renderAt('/finanzas/deudas', '/finanzas/deudas', <Deudas />);
  const names = () => within(screen.getByRole('list', { name: 'Deudas 2026' })).getAllByRole('link').map((a) => a.querySelector('strong')!.textContent);
  await screen.findByRole('heading', { name: 'Deudas 2026' });
  expect(names()).toEqual(['Luis Soto', 'Ana Rojas', 'Juan Pérez']);
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  // Serie: el resumen pasa a ser el de esa serie.
  await userEvent.click(screen.getByRole('tab', { name: 'Súper senior' }));
  expect(names()).toEqual(['Ana Rojas']);
  expect(screen.getByText('Por cobrar · Súper senior')).toBeInTheDocument();
  expect(screen.getByText(/Cobrado \$0 de \$30\.000/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: 'Sin categoría' }));
  expect(names()).toEqual(['Juan Pérez']);
});

it('registra la deuda de una persona que no está en la app', async () => {
  let sent: any = null;
  mockApi({
    'GET /api/seasons': SEASONS,
    'GET /api/players': { items: [item('x', 'Gonzalo Pérez', { status: 'al_dia' })] },
    'POST /api/debts': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return { id: 'd9', playerId: 'nuevo', __status: 201 }; },
  });
  renderAt('/finanzas/deudas/nueva', '/finanzas/deudas/nueva', <NuevaDeuda />);
  await userEvent.type(await screen.findByLabelText('Persona'), 'Gonzalo Núñez');
  await userEvent.click(await screen.findByRole('button', { name: /Crear “Gonzalo Núñez”/ }));
  expect(screen.getByLabelText('Nombres')).toHaveValue('Gonzalo');
  expect(screen.getByLabelText('Apellidos')).toHaveValue('Núñez');
  await userEvent.type(screen.getByLabelText('RUT'), '15.234.567-8');
  await userEvent.type(screen.getByLabelText('Fecha de nacimiento'), '1985-02-02');
  await userEvent.type(screen.getByLabelText('Monto de la deuda'), '60000');
  expect(screen.getByLabelText('Monto de la deuda')).toHaveValue('60.000');
  await userEvent.click(screen.getByRole('button', { name: 'Indumentaria' }));
  await userEvent.type(screen.getByLabelText('Detalle (opcional)'), 'Cuotas sep a dic');
  await userEvent.type(screen.getByLabelText('Plazo para pagar'), '2027-05-05');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(sent).not.toBeNull());
  expect(sent).toEqual({
    year: 2026, amount: 60000, concepts: ['cuotas', 'indumentaria'], detail: 'Cuotas sep a dic', dueOn: '2027-05-05', playerId: null,
    newPlayer: { firstNames: 'Gonzalo', lastNames: 'Núñez', rut: '15.234.567-8', birthDate: '1985-02-02', phone: null },
  });
  expect(await screen.findByText('otra página')).toBeInTheDocument();
});

it('pagos del jugador: deuda aparte, el pago parte por la deuda y se puede abonar a cuotas', async () => {
  let paid: any = null;
  const settings = { startMonth: 3, endMonth: 12, dueDay: 5 };
  mockApi({
    'GET /api/players/:id/fees': {
      status: { status: 'atrasado', amountDue: 15000, oldDebt: { year: 2026, balance: 60000, dueOn: '2027-05-05', overdue: false } },
      seasons: [{ seasonId: 's', seasonName: '2027', year: 2027, settings, monthlyAmount: 15000, override: null, months: [{ month: 3, amount: 15000, paid: 0, due: 15000, state: 'vencido' }] }],
      payments: [], debts: [debt()], howToPay: null,
    },
    'GET /api/players/:id': playerDetail(),
    'GET /api/positions': { items: POSITIONS },
    'POST /api/debts/:id/payments': (_u: URL, init: RequestInit) => { paid = JSON.parse(String(init.body)); return { id: 'x', __status: 201 }; },
  });
  renderAt('/finanzas/jugadores/p1', '/finanzas/jugadores/:id', <FinanzasJugador />);
  expect(await screen.findByText('Debe 2026 $60.000')).toBeInTheDocument();
  expect(screen.getByText('Cuotas 2027 debe $15.000')).toBeInTheDocument();
  const card = screen.getByRole('region', { name: 'Deuda 2026' });
  expect(within(card).getByText('Cuotas sep a dic 2026')).toBeInTheDocument();
  const remind = screen.getByRole('link', { name: 'Recordar pago por WhatsApp' });
  const text = new URL(remind.getAttribute('href')!).searchParams.get('text')!;
  expect(text).toContain('*Total: $75.000*');
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Cobrar' })).getByRole('button', { name: 'Pago' }));
  expect(within(card).getByRole('radiogroup', { name: '¿A qué se abona?' })).toBeInTheDocument();
  const amount = within(card).getByLabelText('Monto del pago');
  expect(amount).toHaveValue('60.000');
  await userEvent.clear(amount);
  await userEvent.type(amount, '30000');
  expect(within(card).getByText(/quedará debiendo \$30\.000/)).toBeInTheDocument();
  await userEvent.click(within(card).getByRole('button', { name: 'Guardar pago' }));
  await waitFor(() => expect(paid).toMatchObject({ amount: 30000, method: 'transferencia', note: null }));
});

const perfil = (debts: unknown[], sports: object = {}) => {
  mockApi({
    'GET /api/players/:id': playerDetail(),
    'GET /api/positions': { items: POSITIONS },
    'GET /api/players/:id/sports': { seasonName: '2027', played: 0, total: 0, goals: 0, yellow: 0, red: 0, suspended: false, suspension: null, ...sports },
    'GET /api/players/:id/fees': { status: { status: 'al_dia' }, seasons: [], payments: [], howToPay: 'Cuenta Vista 123', debts },
  });
  renderAt('/mi-perfil', '/mi-perfil', <WithMe me={{ id: 'u', name: 'Gonzalo', role: 'jugador', categoryIds: null, playerId: 'p1' }}><MiPerfil /></WithMe>);
};

it('el jugador ve su deuda una sola vez, con el plazo y cómo pagar', async () => {
  perfil([debt({ paid: 20000, balance: 40000, payments: [{ id: 'q', paidOn: '2027-01-10', amount: 20000, method: 'transferencia', note: null }] })]);
  const card = await screen.findByRole('region', { name: 'Deuda 2026' });
  expect(screen.getAllByText('$40.000')).toHaveLength(1);
  expect(within(card).getByText('Cuotas sep a dic')).toBeInTheDocument();
  expect(within(card).getByText('Ya abonaste $20.000 de $60.000.')).toBeInTheDocument();
  expect(within(card).getByText('Paga antes del 05/05/2027 para seguir jugando.')).toBeInTheDocument();
  expect(screen.queryByText('Cuenta Vista 123')).toBeNull();
  await userEvent.click(within(card).getByRole('button', { name: 'Cómo pagar' }));
  const sheet = screen.getByRole('dialog', { name: 'Cómo pagar' });
  expect(within(sheet).getByText('Cuenta Vista 123')).toBeInTheDocument();
  expect(within(sheet).getByText('Tus pagos: 10/01/2027 · $20.000')).toBeInTheDocument();
});

it('deuda vencida avisa que no puede jugar; la pagada queda en una línea', async () => {
  perfil([debt({ overdue: true }), debt({ id: 'd0', year: 2025, paid: 60000, balance: 0 })]);
  expect(await screen.findByText('Venció el 05/05/2027. No puedes jugar hasta pagarla.')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Deuda 2025' })).toHaveTextContent('Deuda 2025Pagada');
});

it('mi temporada: partidos asistidos y promedios de goles y tarjetas', async () => {
  perfil([], { played: 8, total: 10, goals: 3, yellow: 1, red: 1, suspended: true, suspension: { kind: 'fechas', games: 2 } });
  expect(await screen.findByRole('img', { name: 'Asististe a 8 de 10 partidos' })).toBeInTheDocument();
  expect(screen.getByText('1 cada 2,7 partidos')).toBeInTheDocument();
  expect(screen.getByText('1 cada 4 partidos')).toBeInTheDocument();
  expect(screen.getByText('Antigüedad').nextSibling).toHaveTextContent('1 año');
});

it('mi temporada sin partidos: ceros, sin promedios', async () => {
  perfil([]);
  expect(await screen.findByRole('img', { name: 'Asististe a 0 de 0 partidos' })).toBeInTheDocument();
  expect(screen.queryByText(/cada|por partido/)).toBeNull();
});

it('suspendido: aviso arriba con las fechas que quedan', async () => {
  perfil([], { suspended: true, suspension: { kind: 'fechas', games: 3 } });
  const card = await screen.findByRole('region', { name: 'Suspensión' });
  expect(card).toHaveTextContent('Suspendido');
  expect(card).toHaveTextContent('3 fechas');
  expect(card.compareDocumentPosition(screen.getByRole('heading', { name: 'Gonzalo Núñez' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it.each([
  [{ kind: 'fechas', games: 1 }, '1 fecha'],
  [{ kind: 'fallo' }, 'La liga aún no define cuántas fechas son.'],
  [{ kind: 'expulsado' }, 'Estás expulsado de la liga.'],
])('suspensión %o', async (suspension, text) => {
  perfil([], { suspended: true, suspension });
  expect(await screen.findByRole('region', { name: 'Suspensión' })).toHaveTextContent(text);
});

it('sin suspensión no hay aviso', async () => {
  perfil([]);
  await screen.findByRole('heading', { name: 'Gonzalo Núñez' });
  expect(screen.queryByRole('region', { name: 'Suspensión' })).toBeNull();
});
