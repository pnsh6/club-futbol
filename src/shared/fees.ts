import type { FeeStatus } from './types';

export type FeeSettings = { startMonth: number; endMonth: number; dueDay: number };
export const DEFAULT_FEE_SETTINGS: FeeSettings = { startMonth: 3, endMonth: 12, dueDay: 5 };

export type MonthState = 'pagado' | 'sin_cobro' | 'pendiente' | 'vencido';
export type MonthView = { month: number; amount: number; state: MonthState };
export type FeePeriod = { joinedOn: string; leftOn: string | null };
export type SeasonFeeInput = {
  year: number;
  settings: FeeSettings;
  monthlyAmount: number | null;
  periods: FeePeriod[];
  paidMonths: number[];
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
  const paid = new Set(input.paidMonths);
  const waived = new Set(input.waivedMonths);
  return chargeableMonths(input.year, input.settings, input.periods).map((month) => ({
    month,
    amount: input.monthlyAmount!,
    state: paid.has(month) ? 'pagado'
      : waived.has(month) ? 'sin_cobro'
      : today > dueDate(input.year, month, input.settings.dueDay) ? 'vencido'
      : 'pendiente',
  }));
}

export function summarizeFees(seasons: (MonthView[] | null)[], lastPaymentOn: string | null): FeeStatus {
  const known = seasons.filter((s): s is MonthView[] => s !== null);
  if (!known.length) return { status: 'sin_informacion' };
  const due = known.flat().filter((m) => m.state === 'vencido').reduce((a, m) => a + m.amount, 0);
  return {
    status: due > 0 ? 'atrasado' : 'al_dia',
    amountDue: due,
    ...(lastPaymentOn ? { lastPaymentOn } : {}),
  };
}
