import { isMinor } from './dates';
import { normalizeRut } from './rut';

export type ValidationError = { field: string; error: string };

type Validatable = {
  rut: string;
  birthDate: string;
  primaryPosition?: string | null;
  secondaryPositions?: string[];
  guardians?: unknown[];
};

/** Reglas de negocio de la ficha que no cubre el esquema. Devuelve el RUT normalizado si es válido. */
export function validatePlayerInput(
  input: Validatable,
  today: string,
  validPositions: Set<string>,
): { errors: ValidationError[]; rut: string | null } {
  const errors: ValidationError[] = [];
  const rut = normalizeRut(input.rut);
  if (!rut) errors.push({ field: 'rut', error: 'rut_invalido' });
  if (input.birthDate > today) errors.push({ field: 'birthDate', error: 'fecha_invalida' });
  else if (isMinor(input.birthDate, today) && !(input.guardians?.length)) {
    errors.push({ field: 'guardians', error: 'apoderado_requerido' });
  }
  const primary = input.primaryPosition ?? null;
  const secondary = input.secondaryPositions ?? [];
  if (primary && !validPositions.has(primary)) errors.push({ field: 'primaryPosition', error: 'posicion_invalida' });
  if (secondary.some((s) => !validPositions.has(s))) errors.push({ field: 'secondaryPositions', error: 'posicion_invalida' });
  if ((primary && secondary.includes(primary)) || new Set(secondary).size !== secondary.length) {
    errors.push({ field: 'secondaryPositions', error: 'posicion_repetida' });
  }
  return { errors, rut };
}
