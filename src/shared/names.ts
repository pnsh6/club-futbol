/** Nombre corto para mostrar en una línea: primer nombre + primer apellido ("Maximiliano Fernández"). */
export function shortName(firstNames: string | null | undefined, lastNames: string | null | undefined): string {
  const first = (firstNames ?? '').trim().split(/\s+/)[0] ?? '';
  const last = (lastNames ?? '').trim().split(/\s+/)[0] ?? '';
  return `${first} ${last}`.trim();
}

/** Nombre para listas del equipo: el apodo; si no hay, primer nombre + inicial del primer apellido ("David A."). */
export function displayName(nickname: string | null | undefined, firstNames: string | null | undefined, lastNames: string | null | undefined): string {
  const nick = (nickname ?? '').trim();
  if (nick) return nick;
  const first = (firstNames ?? '').trim().split(/\s+/)[0] ?? '';
  const last = (lastNames ?? '').trim().split(/\s+/)[0] ?? '';
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

/** Nombre para estadísticas: inicial del primer nombre + primer apellido ("G. Núñez"). */
export function initialName(firstNames: string | null | undefined, lastNames: string | null | undefined): string {
  const first = (firstNames ?? '').trim().split(/\s+/)[0] ?? '';
  const last = (lastNames ?? '').trim().split(/\s+/)[0] ?? '';
  if (!first) return last;
  return last ? `${first[0].toUpperCase()}. ${last}` : first;
}
