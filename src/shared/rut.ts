/** Calcula el dígito verificador (módulo 11) de un RUT sin DV. */
function checkDigit(body: string): string {
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const r = 11 - (sum % 11);
  return r === 11 ? '0' : r === 10 ? 'K' : String(r);
}

/** Devuelve el RUT como "12345678-5" o null si es inválido. */
export function normalizeRut(input: string): string | null {
  const clean = (input ?? '').replace(/[.\-\s]/g, '').toUpperCase();
  const m = /^(\d{1,8})([\dK])$/.exec(clean);
  if (!m) return null;
  const body = m[1].replace(/^0+/, '') || '0';
  if (body === '0') return null;
  return checkDigit(body) === m[2] ? `${body}-${m[2]}` : null;
}

export function isValidRut(input: string): boolean {
  return normalizeRut(input) !== null;
}

/** "12345678-5" → "12.345.678-5" para mostrar. */
export function formatRut(rut: string): string {
  const [body, dv] = rut.split('-');
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
}
