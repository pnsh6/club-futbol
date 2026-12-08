import type { FeeStatus } from './types';

export type FeeSettings = { startMonth: number; endMonth: number; dueDay: number };
export const DEFAULT_FEE_SETTINGS: FeeSettings = { startMonth: 3, endMonth: 12, dueDay: 5 };

export type MonthState = 'pagado' | 'abonado' | 'sin_cobro' | 'pendiente' | 'vencido';
/** amount = cuota del mes; paid = lo abonado a ese mes; due = lo que falta (0 si pagado o sin cobro). */
export type MonthView = { month: number; amount: number; paid: number; due: number; state: MonthState };
/** Parte de un pago aplicada a un mes; full = ese pago completó el mes. */
export type MonthPayment = { month: number; amount: number; full: boolean };
export type FeePeriod = { joinedOn: string; leftOn: string | null };
export type SeasonFeeInput = {
  year: number;
  settings: FeeSettings;
  monthlyAmount: number | null;
  periods: FeePeriod[];
  payments: MonthPayment[];
  waivedMonths: number[];
};

export const MONTH_SHORT = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const MONTH_LONG = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Meses del calendario en que el jugador estuvo en el club al menos un día. */
export function chargeableMonths(year: number, settings: FeeSettings, periods: FeePeriod[]): number[] {
  const out: number[] = [];
  for (let m = settings.startMonth; m <= settings.endMonth; m++) {
    const first = `${year}-${pad(m)}-01`;
    const last = `${year}-${pad(m)}-${pad(lastDay(year, m))}`;
    if (periods.some((p) => p.joinedOn <= last && (p.leftOn === null || p.leftOn >= first))) out.push(m);
  }
  return out;
}

/** Fecha límite de pago de un mes (el día de plazo, o el último día si el mes es más corto). */
export function dueDate(year: number, month: number, dueDay: number): string {
  return `${year}-${pad(month)}-${pad(Math.min(dueDay, lastDay(year, month)))}`;
}

export function seasonMonths(input: SeasonFeeInput, today: string): MonthView[] | null {
  if (input.monthlyAmount === null) return null;
  const amount = input.monthlyAmount;
  const waived = new Set(input.waivedMonths);
  return chargeableMonths(input.year, input.settings, input.periods).map((month) => {
    const parts = input.payments.filter((p) => p.month === month);
    const paid = parts.reduce((a, p) => a + p.amount, 0);
    // Un mes completado por un pago sigue pagado aunque después cambie la cuota.
    const full = parts.some((p) => p.full) || (parts.length > 0 && paid >= amount);
    const state: MonthState = full ? 'pagado'
      : waived.has(month) ? 'sin_cobro'
      : today > dueDate(input.year, month, input.settings.dueDay) ? 'vencido'
      : paid > 0 ? 'abonado'
      : 'pendiente';
    const due = state === 'pagado' || state === 'sin_cobro' ? 0 : Math.max(amount - paid, 0);
    return { month, amount, paid, due, state };
  });
}

export type OpenMonth = { seasonId: string; month: number; due: number };
export type Allocation = { seasonId: string; month: number; amount: number; full: boolean };

/** Reparte un monto entre meses abiertos, en el orden dado: completa cada uno antes de pasar al siguiente. */
export function allocate(open: OpenMonth[], amount: number): { allocations: Allocation[]; leftover: number } {
  let rest = amount;
  const allocations: Allocation[] = [];
  for (const m of open) {
    if (rest <= 0) break;
    if (m.due <= 0) continue;
    const take = Math.min(rest, m.due);
    allocations.push({ seasonId: m.seasonId, month: m.month, amount: take, full: take === m.due });
    rest -= take;
  }
  return { allocations, leftover: rest };
}

/** Meses con saldo, de la temporada más antigua al más reciente. */
export function openMonths(seasons: { seasonId: string; months: MonthView[] | null }[]): OpenMonth[] {
  return seasons.flatMap((s) => (s.months ?? [])
    .filter((m) => m.state === 'vencido' || m.state === 'pendiente' || m.state === 'abonado')
    .map((m) => ({ seasonId: s.seasonId, month: m.month, due: m.due })));
}

export function summarizeFees(seasons: (MonthView[] | null)[], lastPaymentOn: string | null): FeeStatus {
  const known = seasons.filter((s): s is MonthView[] => s !== null);
  if (!known.length) return { status: 'sin_informacion' };
  const due = known.flat().filter((m) => m.state === 'vencido').reduce((a, m) => a + m.due, 0);
  return {
    status: due > 0 ? 'atrasado' : 'al_dia',
    amountDue: due,
    ...(lastPaymentOn ? { lastPaymentOn } : {}),
  };
}
