import { MONTH_LONG } from './fees';
import type { DebtConcept, OldDebtView, PlayerSeasonFees } from './types';

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

export type OverdueLine = { seasonName: string; month: number; due: number; paid: number };

/** Meses atrasados (vencidos) de todas las temporadas, del más antiguo al más reciente. */
export function overdueLines(seasons: PlayerSeasonFees[]): OverdueLine[] {
  return seasons.flatMap((s) => (s.months ?? [])
    .filter((m) => m.state === 'vencido' && m.due > 0)
    .map((m) => ({ seasonName: s.seasonName, month: m.month, due: m.due, paid: m.paid })));
}

export const CONCEPT_LABEL: Record<DebtConcept, string> = { cuotas: 'Cuotas', inscripcion: 'Inscripción', indumentaria: 'Indumentaria', otro: 'Otro' };

/** De qué es la deuda: el detalle escrito o, si no hay, los conceptos marcados. */
export const debtWhat = (d: Pick<OldDebtView, 'detail' | 'concepts'>) =>
  d.detail ?? d.concepts.map((c, i) => (i === 0 ? CONCEPT_LABEL[c] : CONCEPT_LABEL[c].toLowerCase())).join(' y ');

const dmy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;

/** Texto del aviso de cuotas atrasadas (y deudas de temporadas anteriores) que se abre en WhatsApp. Null si no debe nada. */
export function overdueReminder(firstName: string, clubName: string, seasons: PlayerSeasonFees[], debts: OldDebtView[] = []): string | null {
  const lines = overdueLines(seasons);
  const owed = debts.filter((d) => d.balance > 0);
  if (lines.length === 0 && owed.length === 0) return null;
  const total = lines.reduce((a, l) => a + l.due, 0) + owed.reduce((a, d) => a + d.balance, 0);
  const name = firstName.trim().split(/\s+/)[0];
  return [
    `Hola ${name}, te escribimos de ${clubName}. ${owed.length ? 'Tienes pagos pendientes con el club:' : 'Tienes cuotas atrasadas:'}`,
    ...owed.map((d) => `• Deuda temporada ${d.year} (${debtWhat(d).toLowerCase()}): ${clp(d.balance)}${d.paid > 0 ? ` (abonaste ${clp(d.paid)})` : ''}${d.dueOn ? `, plazo ${dmy(d.dueOn)}` : ''}`),
    ...lines.map((l) => `• ${MONTH_LONG[l.month][0].toUpperCase()}${MONTH_LONG[l.month].slice(1)} ${l.seasonName}: ${clp(l.due)}${l.paid > 0 ? ` (abonaste ${clp(l.paid)})` : ''}`),
    `Total adeudado: ${clp(total)}`,
    'Puedes transferir a la cuenta del club y enviar el comprobante por aquí. ¡Gracias!',
  ].join('\n');
}

/** Enlace de WhatsApp a un teléfono (+569…) con el texto ya escrito. */
export function whatsappUrl(phone: string, text?: string): string {
  const base = `https://wa.me/${phone.replace(/\D/g, '')}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
