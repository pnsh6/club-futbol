export type Period = { joinedOn: string; leftOn: string | null };
export type ExpiryState = 'vencido' | 'por_vencer' | 'vigente' | 'sin_vencimiento';

type Ymd = { y: number; m: number; d: number };
const parse = (s: string): Ymd => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return { y, m, d };
};
const pad = (n: number) => String(n).padStart(2, '0');

/** Meses completos entre dos fechas (from <= to). */
function fullMonths(from: string, to: string): number {
  const a = parse(from);
  const b = parse(to);
  let months = (b.y - a.y) * 12 + (b.m - a.m);
  if (b.d < a.d) months -= 1;
  return Math.max(0, months);
}

export function ageOn(birthDate: string, today: string): number {
  return Math.floor(fullMonths(birthDate, today) / 12);
}

export function isMinor(birthDate: string, today: string): boolean {
  return ageOn(birthDate, today) < 18;
}

export function seniorityMonths(periods: Period[], today: string): number {
  return periods.reduce((acc, p) => acc + fullMonths(p.joinedOn, p.leftOn ?? today), 0);
}

export function formatSeniority(months: number, periodCount: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const y = years === 1 ? '1 año' : `${years} años`;
  const m = rest === 1 ? '1 mes' : `${rest} meses`;
  let text: string;
  if (months === 0) text = 'Menos de 1 mes';
  else if (years === 0) text = m;
  else if (rest === 0) text = y;
  else text = `${y} y ${m}`;
  const p = periodCount === 1 ? '1 período' : `${periodCount} períodos`;
  return `${text} en el club, en ${p}`;
}

/** Suma días a una fecha ISO usando UTC (sin efectos de zona horaria). */
export function addDays(date: string, days: number): string {
  const { y, m, d } = parse(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export const EXPIRY_WARNING_DAYS = 30;

export function expiryState(expiresOn: string | null, today: string): ExpiryState {
  if (!expiresOn) return 'sin_vencimiento';
  if (expiresOn < today) return 'vencido';
  if (expiresOn <= addDays(today, EXPIRY_WARNING_DAYS)) return 'por_vencer';
  return 'vigente';
}

/** Fecha de hoy en Chile, formato YYYY-MM-DD. */
export function todayInChile(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
