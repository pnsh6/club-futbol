import { describe, expect, it } from 'vitest';
import { checkEligibility, type CategoryRule } from '../../src/shared/eligibility';

const senior: CategoryRule = { minAge: 28, maxAge: null, exceptionSlots: 3, senioritySlots: 1, seniorityYears: 3 };
const junior: CategoryRule = { minAge: 18, maxAge: null, exceptionSlots: 0, senioritySlots: 0, seniorityYears: 3 };
const libre: CategoryRule = { minAge: null, maxAge: null, exceptionSlots: 0, senioritySlots: 0, seniorityYears: 3 };

describe('elegibilidad por año de nacimiento (Senior 2026)', () => {
  it('nacido en 1998 o antes entra por edad base', () => {
    expect(checkEligibility(senior, '1998-12-31', 2026, null)).toBe('base');
    expect(checkEligibility(senior, '1980-01-01', 2026, null)).toBe('base');
  });
  it('nacido en 1999 entra por excepción general', () => {
    expect(checkEligibility(senior, '1999-06-01', 2026, null)).toBe('excepcion');
  });
  it('nacido en 2000 solo con 3+ años cumplidos en el club', () => {
    expect(checkEligibility(senior, '2000-03-01', 2026, 3)).toBe('excepcion_antiguedad');
    expect(checkEligibility(senior, '2000-03-01', 2026, 2)).toBe('no');
    expect(checkEligibility(senior, '2000-03-01', 2026, null)).toBe('no');
  });
  it('nacido en 2001 no puede', () => {
    expect(checkEligibility(senior, '2001-01-01', 2026, 20)).toBe('no');
  });
  it('sin excepciones (Junior) solo edad base', () => {
    expect(checkEligibility(junior, '2008-12-31', 2026, null)).toBe('base');
    expect(checkEligibility(junior, '2009-01-01', 2026, null)).toBe('no');
  });
  it('sin regla todos pueden; sin fecha o sin año de temporada no se restringe', () => {
    expect(checkEligibility(libre, '2015-01-01', 2026, null)).toBe('base');
    expect(checkEligibility(senior, '', 2026, null)).toBe('base');
    expect(checkEligibility(senior, '2005-01-01', null, null)).toBe('base');
  });
  it('edad máxima (para categorías formativas)', () => {
    const formativo: CategoryRule = { ...libre, maxAge: 17 };
    expect(checkEligibility(formativo, '2009-05-05', 2026, null)).toBe('base');
    expect(checkEligibility(formativo, '2008-05-05', 2026, null)).toBe('no');
  });
});
