import { checkEligibility, type CategoryRule } from '../../shared/eligibility';
import type { Category } from '../../shared/types';

export type EnrollmentDraft = { principal: string; additional: string[]; shirts: Record<string, string> };
export type CategoryUsage = Record<string, { total: number; exceptions: number; seniority: number }>;

export function toEnrollmentItems(d: EnrollmentDraft) {
  const shirt = (id: string) => (d.shirts[id] ? Number(d.shirts[id]) : null);
  if (!d.principal) return [];
  return [
    { categoryId: d.principal, role: 'principal' as const, shirtNumber: shirt(d.principal) },
    ...d.additional.filter((a) => a !== d.principal).map((a) => ({ categoryId: a, role: 'adicional' as const, shirtNumber: shirt(a) })),
  ];
}

const ruleOf = (c: Category): CategoryRule => ({
  minAge: c.minAge ?? null, maxAge: c.maxAge ?? null, exceptionSlots: c.exceptionSlots ?? 0,
  senioritySlots: c.senioritySlots ?? 0, seniorityYears: c.seniorityYears ?? 3,
});

export type CategoryState = { enabled: boolean; note: string };

/** Si el jugador puede inscribirse en la categoría según las reglas de la liga y los cupos usados por otros. */
export function categoryState(c: Category, birthDate: string, season: number | null, yearsInClub: number, usage: CategoryUsage): CategoryState {
  const rule = ruleOf(c);
  const hasRule = rule.minAge !== null || rule.maxAge !== null;
  if (hasRule && !birthDate) return { enabled: false, note: 'falta fecha de nacimiento' };
  const elig = checkEligibility(rule, birthDate, season, yearsInClub);
  if (elig === 'no') return { enabled: false, note: 'no cumple la edad' };
  const u = usage[c.id] ?? { total: 0, exceptions: 0, seniority: 0 };
  if (c.maxPlayers != null && u.total >= c.maxPlayers) return { enabled: false, note: `cupo lleno (${u.total}/${c.maxPlayers})` };
  if (elig === 'excepcion' || elig === 'excepcion_antiguedad') {
    if (u.exceptions >= rule.exceptionSlots) return { enabled: false, note: 'sin cupos de excepción' };
    if (elig === 'excepcion_antiguedad' && u.seniority >= rule.senioritySlots) return { enabled: false, note: 'sin cupo por antigüedad' };
    const kind = elig === 'excepcion' ? 'excepción' : 'excepción por antigüedad';
    return { enabled: true, note: `${kind} (cupo ${u.exceptions + 1} de ${rule.exceptionSlots})` };
  }
  return { enabled: true, note: '' };
}

type Props = {
  categories: Category[];
  value: EnrollmentDraft;
  onChange: (v: EnrollmentDraft) => void;
  birthDate?: string;
  season?: number | null;
  yearsInClub?: number;
  usage?: CategoryUsage;
};

export function EnrollmentsEditor({ categories, value, onChange, birthDate = '', season = null, yearsInClub = 0, usage = {} }: Props) {
  const active = categories.filter((c) => c.active || c.id === value.principal || value.additional.includes(c.id));
  const state = (c: Category) => categoryState(c, birthDate, season, yearsInClub, usage);
  const label = (c: Category) => {
    const s = state(c);
    return s.note ? `${c.name} — ${s.note}` : c.name;
  };
  const toggle = (id: string, on: boolean) =>
    onChange({ ...value, additional: on ? [...value.additional, id] : value.additional.filter((x) => x !== id) });
  const selected = [value.principal, ...value.additional].filter(Boolean);
  return (
    <div className="full" style={{ display: 'grid', gap: 10 }}>
      <label>Categoría principal
        <select value={value.principal} onChange={(e) => onChange({ ...value, principal: e.target.value, additional: value.additional.filter((a) => a !== e.target.value) })}>
          <option value="">Sin categoría</option>
          {active.map((c) => <option key={c.id} value={c.id} disabled={!state(c).enabled && c.id !== value.principal}>{label(c)}</option>)}
        </select>
      </label>
      <fieldset>
        <legend className="muted">Categorías adicionales en que participa</legend>
        {active.map((c) => {
          const s = state(c);
          const on = value.additional.includes(c.id);
          return (
            <label key={c.id} className={`check${!s.enabled && !on ? ' muted' : ''}`}>
              <input type="checkbox" aria-label={`Adicional: ${c.name}`} disabled={c.id === value.principal || !value.principal || (!s.enabled && !on)}
                checked={on} onChange={(e) => toggle(c.id, e.target.checked)} />
              {c.name}{s.note && <span className="muted small"> · {s.note}</span>}
            </label>
          );
        })}
      </fieldset>
      {selected.map((id) => (
        <label key={id}>N° de camiseta en {categories.find((c) => c.id === id)?.name}
          <input type="number" inputMode="numeric" min={0} max={999} value={value.shirts[id] ?? ''} onChange={(e) => onChange({ ...value, shirts: { ...value.shirts, [id]: e.target.value } })} />
        </label>
      ))}
    </div>
  );
}
