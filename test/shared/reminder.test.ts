import { describe, expect, it } from 'vitest';
import { overdueReminder, whatsappUrl } from '../../src/shared/reminder';

const settings = { startMonth: 3, endMonth: 12, dueDay: 5 };
const season = (name: string, months: any[]) => ({ seasonId: name, seasonName: name, year: Number(name), settings, monthlyAmount: 15000, override: null, months });

const base = { club: 'CD Águilas', today: '2026-12-22', appUrl: 'https://club.test', seasons: [] as any[] };
const debt = (over: object = {}) => ({ id: 'd', playerId: 'p', year: 2026, amount: 30000, concepts: ['cuotas'], detail: 'Saldo nov (10.000) + dic 2026', dueOn: '2026-12-20', paid: 0, waived: 0, waivedReason: null, balance: 30000, overdue: true, payments: [], ...over }) as any;

describe('aviso de cobro', () => {
  it('con acceso: total, plazo y enlace a la app, sin el detalle', () => {
    expect(overdueReminder({ ...base, firstName: 'Paulo Andrés', debts: [debt()], howToPay: 'Cuenta 123', hasAccess: true })).toBe([
      'Hola Paulo 👋', '', 'Tienes un pago pendiente con CD Águilas:', '', '*Total: $30.000*', 'Plazo: venció el 20 de diciembre', '',
      'Cuando transfieras, mándanos el comprobante por aquí.', '', 'Revisa el detalle y cómo pagar en la app:', 'https://club.test', '', '¡Gracias!',
    ].join('\n'));
  });
  it('sin acceso no manda a la app: incluye cómo pagar si está cargado', () => {
    const t = overdueReminder({ ...base, firstName: 'Ana', debts: [debt({ dueOn: '2027-03-05' })], howToPay: 'Cuenta 123' })!;
    expect(t).toContain('Cómo pagar:\nCuenta 123');
    expect(t).toContain('Plazo: hasta el 5 de marzo de 2027');
    expect(t).not.toContain('app');
    expect(overdueReminder({ ...base, firstName: 'Ana', debts: [debt()], hasAccess: true })).toContain('Revisa el detalle en la app:');
  });
  it('suma cuotas vencidas de todas las temporadas y deudas; no pone un plazo que no vale para todo', () => {
    const seasons = [
      season('2025', [{ month: 11, amount: 12000, paid: 0, due: 12000, state: 'vencido' }]),
      season('2026', [{ month: 8, amount: 15000, paid: 10000, due: 5000, state: 'vencido' }, { month: 12, amount: 15000, paid: 0, due: 15000, state: 'pendiente' }]),
    ];
    const t = overdueReminder({ ...base, firstName: 'Ana', seasons, debts: [debt()] })!;
    expect(t).toContain('Tienes pagos pendientes');
    expect(t).toContain('*Total: $47.000*');
    expect(t).not.toContain('Plazo');
  });

  it('no arma aviso si no hay atrasos', () => {
    expect(overdueReminder({ ...base, firstName: 'Ana', seasons: [season('2026', [{ month: 12, amount: 15000, paid: 0, due: 15000, state: 'pendiente' }])] })).toBeNull();
  });

  it('arma el enlace de WhatsApp con el texto codificado', () => {
    expect(whatsappUrl('+56 9 1234 5678')).toBe('https://wa.me/56912345678');
    expect(whatsappUrl('+56912345678', 'Hola $5.000\nTotal')).toBe('https://wa.me/56912345678?text=Hola%20%245.000%0ATotal');
  });
});
