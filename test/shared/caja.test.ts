import { describe, expect, it } from 'vitest';
import { addMonths, cashTotals, expenseSchedule } from '../../src/shared/caja';

describe('calendario de gastos', () => {
  it('suma meses y ajusta al último día del mes', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-30', 2)).toBe('2027-01-30');
    expect(addMonths('2026-07-30', 0)).toBe('2026-07-30');
  });

  it('una vez: una sola cuota', () => {
    expect(expenseSchedule({ kind: 'una_vez', amount: 475000, installments: 1, firstDue: '2027-01-10', endedOn: null }, '2026-12-08'))
      .toEqual([{ seq: 1, dueOn: '2027-01-10', amount: 475000 }]);
  });

  it('en cuotas: reparte el total y la última absorbe el redondeo', () => {
    const s = expenseSchedule({ kind: 'cuotas', amount: 100000, installments: 3, firstDue: '2026-07-30', endedOn: null }, '2026-12-08');
    expect(s).toEqual([
      { seq: 1, dueOn: '2026-07-30', amount: 33333 },
      { seq: 2, dueOn: '2026-08-30', amount: 33333 },
      { seq: 3, dueOn: '2026-09-30', amount: 33334 },
    ]);
  });

  it('mensual: hasta el fin del mes actual, o hasta que se termina', () => {
    const open = expenseSchedule({ kind: 'mensual', amount: 25000, installments: 1, firstDue: '2026-10-15', endedOn: null }, '2026-12-08');
    expect(open.map((x) => x.dueOn)).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
    const ended = expenseSchedule({ kind: 'mensual', amount: 25000, installments: 1, firstDue: '2026-10-15', endedOn: '2026-11-15' }, '2026-12-08');
    expect(ended.map((x) => x.seq)).toEqual([1, 2]);
    expect(expenseSchedule({ kind: 'mensual', amount: 1, installments: 1, firstDue: '2027-02-01', endedOn: null }, '2026-12-08')).toEqual([]);
  });
});

describe('totales de caja', () => {
  it('disponible desde el saldo inicial, por pagar y atrasado', () => {
    const t = cashTotals({
      opening: { amount: 1000000, asOf: '2026-11-01' },
      inflows: [{ date: '2026-10-31', amount: 999 }, { date: '2026-11-01', amount: 200000 }],
      outflows: [{ date: '2026-10-28', amount: 120000 }, { date: '2026-12-03', amount: 40000 }],
      unpaid: [{ dueOn: '2026-11-30', amount: 120000 }, { dueOn: '2026-12-08', amount: 25000 }],
      today: '2026-12-08',
    });
    expect(t).toEqual({ available: 1160000, pending: 145000, overdue: 120000, after: 1015000 });
  });

  it('sin saldo inicial cuenta todo desde 0', () => {
    expect(cashTotals({ opening: null, inflows: [{ date: '2020-01-01', amount: 10 }], outflows: [], unpaid: [], today: '2026-12-08' }).available).toBe(10);
  });
});
