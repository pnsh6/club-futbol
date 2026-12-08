/** Nombre corto para mostrar en una línea: primer nombre + primer apellido ("Maximiliano Fernández"). */
export function shortName(firstNames: string | null | undefined, lastNames: string | null | undefined): string {
  const first = (firstNames ?? '').trim().split(/\s+/)[0] ?? '';
  const last = (lastNames ?? '').trim().split(/\s+/)[0] ?? '';
  return `${first} ${last}`.trim();
}
