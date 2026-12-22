import { todayInChile } from '../shared/dates';
export const STATUS_LABEL: Record<string, string> = { activo: 'Activo', lesionado: 'Lesionado', prestamo: 'A préstamo', baja: 'De baja' };
export const FEE_LABEL: Record<string, string> = { al_dia: 'al día', atrasado: 'atrasado', sin_informacion: 'sin información' };
export const LEAVE_LABEL: Record<string, string> = { fin_contrato: 'Fin de contrato', traspaso: 'Traspaso', retiro: 'Retiro', otro: 'Otro' };
export const DOC_LABEL: Record<string, string> = {
  cedula: 'Cédula de identidad', certificado_medico: 'Certificado médico', autorizacion_apoderado: 'Autorización del apoderado', consentimiento: 'Consentimiento firmado', otro: 'Otro',
};
export const EXPIRY_LABEL: Record<string, string> = { vencido: 'Vencido', por_vencer: 'Por vencer', vigente: 'Vigente', sin_vencimiento: 'Sin vencimiento' };
export const FOOT_LABEL: Record<string, string> = { derecho: 'Derecho', izquierdo: 'Izquierdo', ambos: 'Ambos' };
export const MISSING_LABEL: Record<string, string> = { telefono: 'teléfono', emergencia: 'contacto de emergencia', posicion: 'posición', ingreso: 'fecha de ingreso' };
/** "teléfono, posición y fecha de ingreso". */
export const missingText = (m: string[]) => { const l = m.map((x) => MISSING_LABEL[x]); return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`; };
export const HEALTH_LABEL: Record<string, string> = { fonasa: 'Fonasa', isapre: 'Isapre', otra: 'Otra' };
export const KIND_LABEL: Record<string, string> = { adulta: 'Adulta', serie: 'Serie', escuela: 'Escuela' };

export const clp = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('es-CL')}`;
export const MONTH_STATE_LABEL: Record<string, string> = { pagado: 'Pagado', abonado: 'Abonado', sin_cobro: 'Sin cobro', pendiente: 'Pendiente', vencido: 'Vencido' };
export const METHOD_LABEL: Record<string, string> = { transferencia: 'Transferencia', efectivo: 'Efectivo', otro: 'Otro' };

/** Fecha completa: 30/11/2026 (nacimientos, documentos, historial). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
/** Fecha en listas: "sáb 12/12"; con año solo si no es el del día de hoy ("sáb 12/12/2025"). */
export function dayDate(iso: string | null | undefined, today = todayInChile()): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  const dow = DOW[new Date(Date.UTC(+y, +m - 1, +d)).getUTCDay()];
  return `${dow} ${d}/${m}${y === today.slice(0, 4) ? '' : `/${y}`}`;
}
