/**
 * Reglas de la liga por categoría, por AÑO de nacimiento y temporada:
 * - Edad base: nacidos en (temporada − minAge) o antes.
 * - Excepción general: nacidos un año después del corte (hasta exceptionSlots jugadores).
 * - Excepción por antigüedad: nacidos dos años después, con seniorityYears+ años cumplidos en el club
 *   (cuenta dentro de los exceptionSlots, máximo senioritySlots).
 * - Edad máxima opcional: nacidos en (temporada − maxAge) o después.
 */
export type CategoryRule = {
  minAge: number | null;
  maxAge: number | null;
  exceptionSlots: number;
  senioritySlots: number;
  seniorityYears: number;
};

export type Eligibility = 'base' | 'excepcion' | 'excepcion_antiguedad' | 'no';

export const seasonYear = (seasonName: string | null | undefined): number | null => {
  const m = /\b(\d{4})\b/.exec(seasonName ?? '');
  return m ? Number(m[1]) : null;
};

export function checkEligibility(rule: CategoryRule, birthDate: string, season: number | null, yearsInClub: number | null): Eligibility {
  const born = Number((birthDate ?? '').slice(0, 4));
  if (!born || !season) return 'base';
  if (rule.maxAge !== null && born < season - rule.maxAge) return 'no';
  if (rule.minAge === null) return 'base';
  const cutoff = season - rule.minAge;
  if (born <= cutoff) return 'base';
  if (rule.exceptionSlots > 0 && born === cutoff + 1) return 'excepcion';
  if (rule.senioritySlots > 0 && born === cutoff + 2 && yearsInClub !== null && yearsInClub >= rule.seniorityYears) return 'excepcion_antiguedad';
  return 'no';
}

/** Texto corto de la regla para mostrar en Categorías. */
export function describeRule(rule: CategoryRule, season: number | null): string {
  const parts: string[] = [];
  if (rule.minAge !== null) parts.push(season ? `nacidos en ${season - rule.minAge} o antes (${rule.minAge}+)` : `${rule.minAge} años o más`);
  if (rule.maxAge !== null) parts.push(season ? `nacidos en ${season - rule.maxAge} o después` : `hasta ${rule.maxAge} años`);
  if (rule.minAge !== null && rule.exceptionSlots > 0 && season) {
    let ex = `${rule.exceptionSlots} cupos para nacidos en ${season - rule.minAge + 1}`;
    if (rule.senioritySlots > 0) ex += ` (${rule.senioritySlots} de ${season - rule.minAge + 2} con ${rule.seniorityYears}+ años en el club)`;
    parts.push(ex);
  }
  return parts.length ? parts.join(' · ') : 'Sin restricción de edad';
}
