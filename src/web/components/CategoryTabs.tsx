import { useState } from 'react';
import type { Category } from '../../shared/types';

/** Categoría elegida, la misma en toda la app (Plantel, Cuotas, Finanzas, Partidos, Entrenador). '' = todas. */
export const CAT_KEY = 'club.categoryId';
const LEGACY = 'deportivo.categoryId';

export function storedCategory(): string {
  try { return localStorage.getItem(CAT_KEY) ?? localStorage.getItem(LEGACY) ?? ''; } catch { return ''; }
}

/**
 * Categoría de la pantalla. Con `allowAll`, '' significa "Todas"; sin él (Partidos, Entrenador),
 * si lo guardado es "Todas" o no existe aquí, muestra la primera sin cambiar lo guardado.
 */
export function useCategory(cats: Pick<Category, 'id'>[], allowAll: boolean): [string, (id: string) => void] {
  const [chosen, setChosen] = useState(storedCategory);
  const valid = cats.some((c) => c.id === chosen);
  const value = valid ? chosen : allowAll ? '' : (cats[0]?.id ?? '');
  const set = (id: string) => {
    setChosen(id);
    try { localStorage.setItem(CAT_KEY, id); } catch { /* sin almacenamiento: solo en esta pantalla */ }
  };
  return [value, set];
}

/** Pestañas de categoría: iguales en todas las listas; "Todas" al inicio donde tiene sentido. */
export function CategoryTabs({ cats, value, onChange, allowAll = false, pending = [] }: {
  cats: Pick<Category, 'id' | 'name'>[]; value: string; onChange: (id: string) => void; allowAll?: boolean;
  /** Categorías con algo por responder: llevan un punto. */
  pending?: string[];
}) {
  if (cats.length < (allowAll ? 2 : 1)) return null;
  const tab = (id: string, name: string) => (
    <button key={id || 'todas'} type="button" role="tab" aria-selected={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}
      ref={value === id ? (el) => { el?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); } : undefined}>{name}{pending.includes(id) && <i className="pend" role="img" aria-label="por confirmar" />}</button>
  );
  return (
    <div className="cattabs" role="tablist" aria-label="Categoría">
      {allowAll && tab('', 'Todas')}
      {cats.map((c) => tab(c.id, c.name))}
    </div>
  );
}
