import { describe, expect, it } from 'vitest';
import { DEFAULT_FEE_SETTINGS as D, allocate, chargeableMonths, openMonths, seasonMonths, summarizeFees, type MonthView } from '../../src/shared/fees';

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
  const base = { year: 2026, settings: D, monthlyAmount: 15000, periods: [{ joinedOn: '2024-03-01', leftOn: null }], payments: [{ month: 3, amount: 15000, full: true }, { month: 4, amount: 15000, full: true }], waivedMonths: [5] };
  it('marca pagado, sin cobro, pendiente; el día de plazo aún no vence', () => {
    const m = seasonMonths(base, '2026-06-05')!;
    expect(m.slice(0, 4)).toEqual([
      { month: 3, amount: 15000, paid: 15000, due: 0, state: 'pagado' },
      { month: 4, amount: 15000, paid: 15000, due: 0, state: 'pagado' },
      { month: 5, amount: 15000, paid: 0, due: 0, state: 'sin_cobro' },
      { month: 6, amount: 15000, paid: 0, due: 15000, state: 'pendiente' },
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
  const m = (month: number, state: MonthView['state'], amount = 15000): MonthView =>
    ({ month, amount, state, paid: state === 'pagado' ? amount : 0, due: state === 'pagado' || state === 'sin_cobro' ? 0 : amount });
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

describe('abonos parciales', () => {
  const base = { year: 2026, settings: D, monthlyAmount: 15000, periods: [{ joinedOn: '2024-03-01', leftOn: null }], waivedMonths: [] as number[] };
  it('un abono dentro de plazo deja el mes abonado con lo que falta', () => {
    const m = seasonMonths({ ...base, payments: [{ month: 6, amount: 5000, full: false }] }, '2026-06-03')!;
    expect(m.find((x) => x.month === 6)).toEqual({ month: 6, amount: 15000, paid: 5000, due: 10000, state: 'abonado' });
  });
  it('vencido con abono debe solo lo que falta', () => {
    const m = seasonMonths({ ...base, payments: [{ month: 6, amount: 5000, full: false }] }, '2026-06-06')!;
    expect(m.find((x) => x.month === 6)).toMatchObject({ state: 'vencido', paid: 5000, due: 10000 });
    const months = m.filter((x) => x.month <= 6);
    expect(summarizeFees([months], null)).toMatchObject({ status: 'atrasado', amountDue: 45000 + 10000 });
  });
  it('un mes completado sigue pagado aunque suba la cuota', () => {
    const m = seasonMonths({ ...base, monthlyAmount: 20000, payments: [{ month: 3, amount: 15000, full: true }] }, '2026-06-06')!;
    expect(m[0]).toMatchObject({ state: 'pagado', due: 0 });
  });
  it('dos abonos que suman la cuota completan el mes', () => {
    const m = seasonMonths({ ...base, payments: [{ month: 3, amount: 5000, full: false }, { month: 3, amount: 10000, full: true }] }, '2026-06-06')!;
    expect(m[0].state).toBe('pagado');
  });
  it('reparte desde el mes más antiguo y deja el resto abonado', () => {
    const open = openMonths([
      { seasonId: 'a', months: [{ month: 12, amount: 12000, paid: 2000, due: 10000, state: 'vencido' }] },
      { seasonId: 'b', months: [{ month: 3, amount: 15000, paid: 0, due: 15000, state: 'pagado' }, { month: 4, amount: 15000, paid: 0, due: 15000, state: 'vencido' }, { month: 5, amount: 15000, paid: 0, due: 15000, state: 'pendiente' }] },
    ]);
    expect(open.map((o) => `${o.seasonId}${o.month}`)).toEqual(['a12', 'b4', 'b5']);
    expect(allocate(open, 30000)).toEqual({
      allocations: [
        { seasonId: 'a', month: 12, amount: 10000, full: true },
        { seasonId: 'b', month: 4, amount: 15000, full: true },
        { seasonId: 'b', month: 5, amount: 5000, full: false },
      ],
      leftover: 0,
    });
    expect(allocate(open, 50000).leftover).toBe(10000);
  });
});
