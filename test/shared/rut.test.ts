import { describe, expect, it } from 'vitest';
import { isValidRut, normalizeRut } from '../../src/shared/rut';

describe('normalizeRut', () => {
  it('normaliza formatos válidos', () => {
    expect(normalizeRut('12.345.678-5')).toBe('12345678-5');
    expect(normalizeRut('123456785')).toBe('12345678-5');
    expect(normalizeRut('10.000.013-k')).toBe('10000013-K');
    expect(normalizeRut('10000004-0')).toBe('10000004-0');
    expect(normalizeRut(' 12345678-5 ')).toBe('12345678-5');
  });
  it('rechaza inválidos', () => {
    expect(normalizeRut('12.345.678-4')).toBeNull();
    expect(normalizeRut('abc')).toBeNull();
    expect(normalizeRut('')).toBeNull();
  });
  it('isValidRut', () => {
    expect(isValidRut('11.111.111-1')).toBe(true);
    expect(isValidRut('11.111.111-2')).toBe(false);
  });
});

import { formatRutInput } from '../../src/shared/rut';
it('formatea el RUT mientras se escribe', () => {
  expect(formatRutInput('123456785')).toBe('12.345.678-5');
  expect(formatRutInput('12.345.678-5')).toBe('12.345.678-5');
  expect(formatRutInput('7654321k')).toBe('7.654.321-K');
  expect(formatRutInput('12')).toBe('1-2');
  expect(formatRutInput('1')).toBe('1');
  expect(formatRutInput('')).toBe('');
});
