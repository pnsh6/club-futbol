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

function groupBy<T>(items: T[], key: (t: T) => string) {
  const m = new Map<string, T[]>();
  for (const it of items) m.set(key(it), [...(m.get(key(it)) ?? []), it]);
  return m;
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
  const selected = [value.principal, ...value.additional].filter(Boolean);
  const active = categories.filter((c) => c.active || selected.includes(c.id));
  const states = new Map(active.map((c) => [c.id, categoryState(c, birthDate, season, yearsInClub, usage)]));
  const available = active.filter((c) => states.get(c.id)!.enabled || selected.includes(c.id));
  const blocked = active.filter((c) => !available.includes(c));

  if (!birthDate && selected.length === 0) {
    return <p className="muted full enroll-hint">Ingresa la fecha de nacimiento para ver las categorías en que puede jugar.</p>;
  }

  const setPrincipal = (id: string) => {
    const principal = value.principal === id ? '' : id;
    onChange({ ...value, principal, additional: value.additional.filter((a) => a !== principal) });
  };
  const toggleAdditional = (id: string) => {
    const on = value.additional.includes(id);
    onChange({ ...value, additional: on ? value.additional.filter((x) => x !== id) : [...value.additional, id] });
  };
  const chip = (c: Category, on: boolean, role: 'radio' | 'checkbox', onClick: () => void) => {
    const note = states.get(c.id)!.note;
    return (
      <button key={c.id} type="button" role={role} aria-checked={on} className={`pick${on ? ' on' : ''}`} onClick={onClick}>
        <span>{c.name}</span>{note && <small>{note}</small>}
      </button>
    );
  };
  const extras = available.filter((c) => c.id !== value.principal);

  return (
    <div className="full enroll">
      <div className="pick-group">
        <span className="muted" id="enr-principal">Categoría principal</span>
        <div role="radiogroup" aria-labelledby="enr-principal" className="picks">
          {available.length ? available.map((c) => chip(c, c.id === value.principal, 'radio', () => setPrincipal(c.id)))
            : <span className="muted small">No cumple ninguna categoría esta temporada.</span>}
        </div>
      </div>
      {value.principal && extras.length > 0 && (
        <div className="pick-group">
          <span className="muted" id="enr-extra">También juega en <span className="small">(opcional)</span></span>
          <div role="group" aria-labelledby="enr-extra" className="picks">
            {extras.map((c) => chip(c, value.additional.includes(c.id), 'checkbox', () => toggleAdditional(c.id)))}
          </div>
        </div>
      )}
      {[...groupBy(blocked, (c) => states.get(c.id)!.note)].map(([note, cs]) => (
        <p key={note} className="muted small enroll-blocked">{note[0].toUpperCase() + note.slice(1)}: {cs.map((c) => c.name).join(', ')}</p>
      ))}
      {selected.map((id) => (
        <label key={id}>N° de camiseta en {categories.find((c) => c.id === id)?.name}
          <input type="number" inputMode="numeric" min={0} max={999} value={value.shirts[id] ?? ''} onChange={(e) => onChange({ ...value, shirts: { ...value.shirts, [id]: e.target.value } })} />
        </label>
      ))}
    </div>
  );
}
