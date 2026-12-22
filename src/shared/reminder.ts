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

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "20 de diciembre" (con año solo si es otro). */
const longDay = (iso: string, today: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}${iso.slice(0, 4) !== today.slice(0, 4) ? ` de ${iso.slice(0, 4)}` : ''}`;

/**
 * Aviso de cobro que se abre en WhatsApp: corto, con el total; el detalle se ve en la app. Null si no debe nada.
 * Solo manda a la app a quien tiene acceso; al resto le va cómo pagar en el mismo mensaje (si está cargado).
 */
export function overdueReminder(o: {
  firstName: string; club: string; today: string; seasons: PlayerSeasonFees[]; debts?: OldDebtView[];
  howToPay?: string | null; hasAccess?: boolean; appUrl: string;
}): string | null {
  const lines = overdueLines(o.seasons);
  const owed = (o.debts ?? []).filter((d) => d.balance > 0);
  if (lines.length === 0 && owed.length === 0) return null;
  const total = lines.reduce((a, l) => a + l.due, 0) + owed.reduce((a, d) => a + d.balance, 0);
  // El plazo va solo si vale para todo lo que se cobra.
  const due = lines.length === 0 && owed.every((d) => d.dueOn === owed[0].dueOn) ? owed[0].dueOn : null;
  const pay = o.howToPay?.trim();
  return [
    `Hola ${o.firstName.trim().split(/\s+/)[0]} 👋`,
    `Tienes ${lines.length + owed.length === 1 ? 'un pago pendiente' : 'pagos pendientes'} con ${o.club}:`,
    `*Total: ${clp(total)}*${due ? `\nPlazo: ${due < o.today ? 'venció el' : 'hasta el'} ${longDay(due, o.today)}` : ''}`,
    !o.hasAccess && pay ? `Cómo pagar:\n${pay}` : '',
    'Cuando transfieras, mándanos el comprobante por aquí.',
    o.hasAccess ? `Revisa el detalle${pay ? ' y cómo pagar' : ''} en la app:\n${o.appUrl}` : '',
    '¡Gracias!',
  ].filter(Boolean).join('\n\n');
}

/** Enlace de WhatsApp a un teléfono (+569…) con el texto ya escrito. */
export function whatsappUrl(phone: string, text?: string): string {
  const base = `https://wa.me/${phone.replace(/\D/g, '')}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
