import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import Ficha from '../../src/web/pages/Ficha';
import { POSITIONS, mockApi, renderAt } from './mock-api';

const detail = (over: any = {}) => ({
  player: {
    id: 'p1', rut: '12345678-5', firstNames: 'Juan', lastNames: 'Pérez', birthDate: '1998-04-10', age: 28, status: 'activo',
    primaryPosition: 'DC', secondaryPositions: ['EI'], photoUrl: null, hasInsurance: false, consentHealth: true, consentImage: false,
    nationality: 'Chilena', phone: '+569', email: null, instagram: 'juan.perez', profession: 'Profesor', address: null, leagueRegistrationNo: 'A-1', dominantFoot: 'derecho',
    heightCm: 178, weightKg: 74, healthProvider: 'fonasa', healthProviderName: null, bloodType: 'O+', allergies: null,
    emergencyName: 'María', emergencyPhone: '+5692', emergencyRelation: 'Madre', statusNote: null, statusChangedAt: null,
    insuranceCompany: null, insurancePolicy: null, insuranceCoverage: null, insuranceValidUntil: null, consentDate: '2026-01-01', consentSignedBy: 'Juan Pérez',
  },
  guardians: [],
  periods: [{ id: 'a', joinedOn: '2020-01-15', leftOn: '2022-03-10', leaveReason: 'traspaso' }, { id: 'b', joinedOn: '2024-05-01', leftOn: null, leaveReason: null }],
  seniority: { months: 56, text: '4 años y 8 meses en el club, en 2 períodos' },
  enrollments: { current: [{ categoryId: 'c', categoryName: 'Primera adulta', seasonId: 's', seasonName: '2027', role: 'principal', shirtNumber: 9 }], history: [] },
  documents: [],
  fee: { status: 'sin_informacion' },
  ...over,
});

it('muestra antigüedad, cuotas, posiciones y oculta apoderados si no hay', async () => {
  mockApi({ 'GET /api/players/:id': detail(), 'GET /api/positions': { items: POSITIONS } });
  renderAt('/jugadores/p1', '/jugadores/:id', <Ficha />);
  expect(await screen.findByText('4 años y 8 meses en el club, en 2 períodos')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Cuotas: sin información/ })).toHaveAttribute('href', '/finanzas/jugadores/p1');
  expect(screen.queryByRole('tab', { name: 'Cuotas' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Cuotas' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Apoderados' })).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Delantero centro: 1, principal' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Extremo izquierdo: 2' })).toBeInTheDocument();
  expect(screen.getByText(/12\.345\.678-5/)).toBeInTheDocument();
  expect(screen.getByText('Profesor')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Llamar' })).toHaveAttribute('href', 'tel:+569');
  expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/569');
  expect(screen.queryByRole('tab', { name: 'Salud' })).not.toBeInTheDocument();
  expect(screen.getByText('María')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /@juan\.perez/ })).toHaveAttribute('href', 'https://www.instagram.com/juan.perez/');
});

it('muestra apoderados solo si es menor de 18', async () => {
  const minor = detail();
  mockApi({
    'GET /api/players/:id': detail({ player: { ...minor.player, age: 15, birthDate: '2011-04-10' }, guardians: [{ id: 'g', name: 'María Soto', rut: null, phone: '+569', email: null, relation: 'Madre', isPrimary: true }] }),
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/jugadores/p1', '/jugadores/:id', <Ficha />);
  expect(await screen.findByRole('heading', { name: 'Apoderados' })).toBeInTheDocument();
  expect(screen.getByText('María Soto')).toBeInTheDocument();
});

it('muestra el teléfono en contacto aunque no esté registrado', async () => {
  const base = detail();
  mockApi({ 'GET /api/players/:id': { ...base, player: { ...base.player, phone: null } }, 'GET /api/positions': { items: POSITIONS } });
  renderAt('/jugadores/p1', '/jugadores/:id', <Ficha />);
  expect(await screen.findByText('Teléfono')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Agregar' })).toHaveAttribute('href', '/jugadores/p1/editar');
});

it('adulto con apoderados guardados no los muestra', async () => {
  mockApi({
    'GET /api/players/:id': detail({ guardians: [{ id: 'g', name: 'María Soto', rut: null, phone: '+569', email: null, relation: 'Madre', isPrimary: true }] }),
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/jugadores/p1', '/jugadores/:id', <Ficha />);
  expect(await screen.findByText('Datos personales')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Apoderados' })).not.toBeInTheDocument();
});

it('en la ficha solo resume lo pagado y lo adeudado, sin acciones', async () => {
  mockApi({
    'GET /api/players/:id': detail({ fee: { status: 'atrasado', amountDue: 30000, lastPaymentOn: '2026-03-03' } }),
    'GET /api/positions': { items: POSITIONS },
    'GET /api/players/:id/fees': {
      status: { status: 'atrasado', amountDue: 30000 },
      seasons: [{ seasonId: 's', seasonName: '2026', year: 2026, settings: { startMonth: 3, endMonth: 12, dueDay: 5 }, monthlyAmount: 15000, override: null, months: [
        { month: 3, amount: 15000, paid: 15000, due: 0, state: 'pagado' },
        { month: 4, amount: 15000, paid: 15000, due: 0, state: 'pagado' },
        { month: 5, amount: 15000, paid: 5000, due: 10000, state: 'vencido' },
        { month: 6, amount: 15000, paid: 0, due: 15000, state: 'vencido' },
        { month: 7, amount: 15000, paid: 0, due: 0, state: 'sin_cobro' },
      ] }],
      payments: [{ id: 'x', seasonId: 's', seasonName: '2026', paidOn: '2026-03-03', amount: 35000, method: 'transferencia', note: null, months: [3, 4, 5], source: 'manual',
        allocations: [{ seasonId: 's', seasonName: '2026', month: 3, amount: 15000, full: true }, { seasonId: 's', seasonName: '2026', month: 4, amount: 15000, full: true }, { seasonId: 's', seasonName: '2026', month: 5, amount: 5000, full: false }] }],
    },
  });
  renderAt('/jugadores/p1', '/jugadores/:id', <Ficha />);
  expect(await screen.findByText('Pagado 2026')).toBeInTheDocument();
  expect(await screen.findByText('$35.000')).toBeInTheDocument();
  expect(screen.getByText('$30.000')).toBeInTheDocument();
  expect(screen.getByText('2 de 5')).toBeInTheDocument();
  expect(screen.getByText('Con abono: $5.000 de $15.000 (May, atrasada)')).toBeInTheDocument();
  expect(screen.getByText('1 atrasada · 1 sin cobro')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Registrar pago' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Anular' })).not.toBeInTheDocument();
});

it('muestra la asistencia y goles de la temporada', async () => {
  mockApi({
    'GET /api/players/:id': detail(), 'GET /api/positions': { items: POSITIONS },
    'GET /api/players/:id/sports': { seasonName: '2026', played: 14, total: 16, goals: 3, yellow: 1, red: 0, suspended: true },
  });
  renderAt('/jugadores/p1', '/jugadores/:id', <Ficha />);
  expect(await screen.findByText('14 de 16 partidos')).toBeInTheDocument();
  expect(screen.getByText('3 goles')).toBeInTheDocument();
  expect(screen.getByText('🟥 Suspendido')).toBeInTheDocument();
});
