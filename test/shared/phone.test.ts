import { expect, it } from 'vitest';
import { formatPhone, formatPhoneInput, normalizePhone } from '../../src/shared/phone';

it('normaliza celulares chilenos a +569XXXXXXXX', () => {
  expect(normalizePhone('912345678')).toBe('+56912345678');
  expect(normalizePhone('+56 9 1234 5678')).toBe('+56912345678');
  expect(normalizePhone('56912345678')).toBe('+56912345678');
  expect(normalizePhone('12345')).toBeNull();
});
it('muestra +56 9 XXXXXXXX', () => {
  expect(formatPhone('+56912345678')).toBe('+56 9 12345678');
  expect(formatPhone('otro')).toBe('otro');
});
it('formatea mientras se escribe', () => {
  expect(formatPhoneInput('9')).toBe('+56 9');
  expect(formatPhoneInput('9123')).toBe('+56 9 123');
  expect(formatPhoneInput('912345678')).toBe('+56 9 12345678');
  expect(formatPhoneInput('+56 9 1234567899')).toBe('+56 9 12345678');
  expect(formatPhoneInput('')).toBe('');
});
