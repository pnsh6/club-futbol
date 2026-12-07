/** Dígitos del celular después del "+56 9" (hasta 8), o null si no parte como celular chileno. */
function mobileRest(input: string): string | null {
  let d = (input ?? '').replace(/\D/g, '');
  if (d.startsWith('56')) d = d.slice(2);
  if (!d) return null;
  return d.startsWith('9') ? d.slice(1) : d;
}

/** Normaliza un celular chileno a "+569XXXXXXXX"; null si no tiene 8 dígitos tras el 9. */
export function normalizePhone(input: string): string | null {
  const rest = mobileRest(input);
  return rest !== null && /^\d{8}$/.test(rest) ? `+569${rest}` : null;
}

/** "+56912345678" → "+56 9 12345678" para mostrar; cualquier otro valor se muestra tal cual. */
export function formatPhone(stored: string): string {
  const m = /^\+569(\d{8})$/.exec(stored ?? '');
  return m ? `+56 9 ${m[1]}` : stored;
}

/** Formatea mientras se escribe: "+56 9 XXXXXXXX". */
export function formatPhoneInput(input: string): string {
  const rest = mobileRest(input);
  if (rest === null) return '';
  const r = rest.slice(0, 8);
  return r ? `+56 9 ${r}` : '+56 9';
}
