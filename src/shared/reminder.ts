import { MONTH_LONG } from './fees';
import type { PlayerSeasonFees } from './types';

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

export type OverdueLine = { seasonName: string; month: number; due: number; paid: number };

/** Meses atrasados (vencidos) de todas las temporadas, del más antiguo al más reciente. */
export function overdueLines(seasons: PlayerSeasonFees[]): OverdueLine[] {
  return seasons.flatMap((s) => (s.months ?? [])
    .filter((m) => m.state === 'vencido' && m.due > 0)
    .map((m) => ({ seasonName: s.seasonName, month: m.month, due: m.due, paid: m.paid })));
}

/** Texto del aviso de cuotas atrasadas que se abre en WhatsApp. Null si no hay atrasos. */
export function overdueReminder(firstName: string, clubName: string, seasons: PlayerSeasonFees[]): string | null {
  const lines = overdueLines(seasons);
  if (lines.length === 0) return null;
  const total = lines.reduce((a, l) => a + l.due, 0);
  const name = firstName.trim().split(/\s+/)[0];
  return [
    `Hola ${name}, te escribimos de ${clubName}. Tienes cuotas atrasadas:`,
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
