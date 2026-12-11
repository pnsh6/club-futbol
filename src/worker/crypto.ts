/** Hash de claves y códigos (PBKDF2) y utilidades aleatorias, con WebCrypto. */
/** Pocas iteraciones a propósito: el plan gratis de Workers da ~10 ms de CPU por llamada, y una clave de 4 números se protege con el bloqueo por intentos, no con el hash. */
const ITER = 10_000;
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string): Uint8Array<ArrayBuffer> => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));

async function derive(secret: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}

/** "pbkdf2$iter$sal$hash" */
export async function hashSecret(secret: string, iterations = ITER): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iterations}$${hex(salt)}$${await derive(secret, salt, iterations)}`;
}

export async function verifySecret(secret: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [kind, iter, salt, hash] = stored.split('$');
  if (kind !== 'pbkdf2' || !hash) return false;
  const got = await derive(secret, unhex(salt), Number(iter));
  let diff = got.length ^ hash.length;
  for (let i = 0; i < Math.min(got.length, hash.length); i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

/** Hash de relleno para que un RUT inexistente tarde lo mismo. */
export const DUMMY_HASH = `pbkdf2$${ITER}$00000000000000000000000000000000$00`;

/** n dígitos al azar (sin sesgo). */
export function randomDigits(n: number): string {
  let out = '';
  while (out.length < n) {
    const b = crypto.getRandomValues(new Uint8Array(1))[0];
    if (b < 250) out += String(b % 10);
  }
  return out;
}

export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}
