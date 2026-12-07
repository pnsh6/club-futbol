/** Texto de búsqueda: minúsculas, sin tildes; los RUT sin puntos ni guion. */
export function searchKey(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.\-]/g, '').replace(/\s+/g, ' ').trim();
}

export function playerSearchText(p: { firstNames: string; lastNames: string; rut: string }): string {
  return searchKey(`${p.firstNames} ${p.lastNames} ${p.lastNames} ${p.firstNames} ${p.rut}`);
}
