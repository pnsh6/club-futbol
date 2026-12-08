import { describe, expect, it } from 'vitest';
import { DEFAULT_FEE_SETTINGS as D, chargeableMonths, seasonMonths, summarizeFees, type MonthView } from '../../src/shared/fees';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('chargeableMonths', () => {
  it('cobra marzo a diciembre a quien está todo el año', () => {
    expect(chargeableMonths(2026, D, [{ joinedOn: '2024-03-01', leftOn: null }])).toEqual(range(3, 12));
  });
  it('incluye el mes de llegada', () => {
    expect(chargeableMonths(2026, D, [{ joinedOn: '2026-05-20', leftOn: null }])).toEqual(range(5, 12));
  });
  it('incluye el mes de salida', () => {
    expect(chargeableMonths(2026, D, [{ joinedOn: '2024-03-01', leftOn: '2026-07-10' }])).toEqual(range(3, 7));
  });
  it('solo los meses dentro de algún período', () => {
    expect(chargeableMonths(2026, D, [
      { joinedOn: '2026-03-01', leftOn: '2026-04-15' },
      { joinedOn: '2026-09-01', leftOn: null },
    ])).toEqual([3, 4, 9, 10, 11, 12]);
  });
  it('nada si el período terminó antes', () => {
    expect(chargeableMonths(2026, D, [{ joinedOn: '2020-03-01', leftOn: '2025-11-30' }])).toEqual([]);
  });
  it('respeta el calendario configurado', () => {
    expect(chargeableMonths(2026, { startMonth: 4, endMonth: 11, dueDay: 10 }, [{ joinedOn: '2024-03-01', leftOn: null }])).toEqual(range(4, 11));
  });
});

describe('seasonMonths', () => {
  const base = { year: 2026, settings: D, monthlyAmount: 15000, periods: [{ joinedOn: '2024-03-01', leftOn: null }], paidMonths: [3, 4], waivedMonths: [5] };
  it('marca pagado, sin cobro, pendiente; el día de plazo aún no vence', () => {
    const m = seasonMonths(base, '2026-06-05')!;
    expect(m.slice(0, 4)).toEqual([
      { month: 3, amount: 15000, state: 'pagado' },
      { month: 4, amount: 15000, state: 'pagado' },
      { month: 5, amount: 15000, state: 'sin_cobro' },
      { month: 6, amount: 15000, state: 'pendiente' },
    ]);
    expect(m).toHaveLength(10);
  });
  it('al día siguiente del plazo el mes vence', () => {
    expect(seasonMonths(base, '2026-06-06')![3].state).toBe('vencido');
  });
  it('sin monto configurado no hay cálculo', () => {
    expect(seasonMonths({ ...base, monthlyAmount: null }, '2026-06-06')).toBeNull();
  });
});

describe('summarizeFees', () => {
  const m = (month: number, state: MonthView['state'], amount = 15000): MonthView => ({ month, amount, state });
  it('suma la deuda vencida', () => {
    expect(summarizeFees([[m(5, 'pagado'), m(6, 'vencido'), m(7, 'vencido'), m(8, 'pendiente')]], '2026-05-02'))
      .toEqual({ status: 'atrasado', amountDue: 30000, lastPaymentOn: '2026-05-02' });
  });
  it('arrastra la deuda de temporadas anteriores', () => {
    expect(summarizeFees([[m(12, 'vencido', 12000)], [m(3, 'pagado')]], '2027-03-01'))
      .toEqual({ status: 'atrasado', amountDue: 12000, lastPaymentOn: '2027-03-01' });
  });
  it('al día sin vencidos', () => {
    expect(summarizeFees([[m(3, 'pagado'), m(4, 'pendiente')]], null)).toEqual({ status: 'al_dia', amountDue: 0 });
  });
  it('sin información si no hay temporadas calculables', () => {
    expect(summarizeFees([], null)).toEqual({ status: 'sin_informacion' });
    expect(summarizeFees([null], null)).toEqual({ status: 'sin_informacion' });
  });
});
