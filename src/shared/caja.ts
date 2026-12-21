/** Caja del club: calendario de gastos y cálculo del disponible. Lógica pura, sin base de datos. */

export type ExpenseKind = 'una_vez' | 'mensual' | 'cuotas';
export type IncomeKind = 'auspicio' | 'rifa' | 'aporte' | 'otro';

export type ExpenseDef = {
  kind: ExpenseKind;
  /** una_vez/cuotas: total; mensual: monto de cada mes. */
  amount: number;
  installments: number;
  firstDue: string;
  /** Mensual: último vencimiento que se cobra (inclusive). */
  endedOn: string | null;
};

export type ScheduleItem = { seq: number; dueOn: string; amount: number };

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Suma meses a una fecha ISO; si el día no existe en el mes destino, usa el último día. */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  return `${ty}-${pad(tm)}-${pad(Math.min(d, daysIn(ty, tm)))}`;
}

export const endOfMonth = (iso: string) => {
  const [y, m] = iso.split('-').map(Number);
  return `${y}-${pad(m)}-${pad(daysIn(y, m))}`;
};

/**
 * Calendario de un gasto. Mensual: meses que vencen hasta el fin del mes de `today`
 * (o hasta `endedOn`), para que un gasto sin fin no sume deuda futura infinita.
 */
export function expenseSchedule(e: ExpenseDef, today: string): ScheduleItem[] {
  if (e.kind === 'una_vez') return [{ seq: 1, dueOn: e.firstDue, amount: e.amount }];
  if (e.kind === 'cuotas') {
    const n = e.installments;
    const base = Math.floor(e.amount / n);
    return Array.from({ length: n }, (_, i) => ({
      seq: i + 1,
      dueOn: addMonths(e.firstDue, i),
      amount: i === n - 1 ? e.amount - base * (n - 1) : base,
    }));
  }
  const limit = e.endedOn && e.endedOn < endOfMonth(today) ? e.endedOn : endOfMonth(today);
  const out: ScheduleItem[] = [];
  for (let i = 0; i < 600; i++) {
    const dueOn = addMonths(e.firstDue, i);
    if (dueOn > limit) break;
    out.push({ seq: i + 1, dueOn, amount: e.amount });
  }
  return out;
}

export type CashTotals = { available: number; pending: number; overdue: number; after: number };

/** Disponible = saldo inicial + entradas − salidas (desde la fecha del saldo inicial). */
export function cashTotals(input: {
  opening: { amount: number; asOf: string } | null;
  inflows: { date: string; amount: number }[];
  outflows: { date: string; amount: number }[];
  unpaid: { dueOn: string; amount: number }[];
  today: string;
}): CashTotals {
  const from = input.opening?.asOf ?? '';
  const sum = (xs: { date: string; amount: number }[]) => xs.filter((x) => x.date >= from).reduce((a, x) => a + x.amount, 0);
  const available = (input.opening?.amount ?? 0) + sum(input.inflows) - sum(input.outflows);
  const pending = input.unpaid.reduce((a, x) => a + x.amount, 0);
  const overdue = input.unpaid.filter((x) => x.dueOn < input.today).reduce((a, x) => a + x.amount, 0);
  return { available, pending, overdue, after: available - pending };
}

// Tipos que comparten la API y la web.
export type ExpenseCategory = { id: string; name: string; sort: number; active: boolean };
export type ExpenseItemView = ScheduleItem & { paidOn: string | null; receiptUrl: string | null; overdue: boolean };
export type ExpenseView = {
  id: string; description: string; categoryId: string; categoryName: string; kind: ExpenseKind;
  amount: number; installments: number; firstDue: string; endedOn: string | null; note: string | null;
  docUrl: string | null; docName: string | null;
  items: ExpenseItemView[]; paid: number; remaining: number;
};
export type ExpenseListItem = Omit<ExpenseView, 'items' | 'note' | 'docUrl' | 'docName'> & { paidCount: number; itemCount: number; nextDue: string | null };
export type UpcomingItem = {
  expenseId: string; description: string; categoryName: string; kind: ExpenseKind;
  seq: number; of: number | null; dueOn: string; amount: number; overdue: boolean;
};
export type Movement = {
  kind: 'cuotas' | 'deudas' | 'ingreso' | 'gasto'; date: string; description: string; detail: string; amount: number;
  id: string | null; expenseId?: string; receiptUrl?: string | null;
};
export type CashSummary = CashTotals & {
  opening: { amount: number; asOf: string } | null;
  upcoming: UpcomingItem[];
  month: string;
  movements: Movement[];
  expenses: ExpenseListItem[];
};
