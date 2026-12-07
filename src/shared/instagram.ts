const HANDLE = /^[A-Za-z0-9._]{1,30}$/;

/** Acepta "usuario", "@usuario" o un enlace al perfil; devuelve solo el usuario, o null si no es válido. */
export function normalizeInstagram(input: string): string | null {
  let s = input.trim();
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i);
  if (m) s = m[1];
  s = s.replace(/^@/, '');
  return HANDLE.test(s) ? s : null;
}

export const instagramUrl = (handle: string) => `https://www.instagram.com/${handle}/`;
