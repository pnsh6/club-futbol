import { describe, expect, it } from 'vitest';
import { ageOn, expiryState, formatSeniority, isMinor, seniorityMonths } from '../../src/shared/dates';

describe('fechas', () => {
  it('edad y minoría', () => {
    expect(ageOn('2008-12-08', '2026-12-07')).toBe(17);
    expect(isMinor('2008-12-08', '2026-12-07')).toBe(true);
    expect(isMinor('2008-12-07', '2026-12-07')).toBe(false);
  });
  it('antigüedad', () => {
    const p = [
      { joinedOn: '2020-01-15', leftOn: '2022-03-10' },
      { joinedOn: '2024-05-01', leftOn: null },
    ];
    expect(seniorityMonths(p, '2026-12-07')).toBe(56);
    expect(formatSeniority(56, 2)).toBe('4 años y 8 meses en el club, en 2 períodos');
    expect(formatSeniority(12, 1)).toBe('1 año en el club, en 1 período');
    expect(formatSeniority(1, 1)).toBe('1 mes en el club, en 1 período');
    expect(formatSeniority(0, 1)).toBe('Menos de 1 mes en el club, en 1 período');
  });
  it('vencimientos', () => {
    expect(expiryState('2026-12-06', '2026-12-07')).toBe('vencido');
    expect(expiryState('2027-01-06', '2026-12-07')).toBe('por_vencer');
    expect(expiryState('2027-01-07', '2026-12-07')).toBe('vigente');
    expect(expiryState(null, '2026-12-07')).toBe('sin_vencimiento');
  });
});
