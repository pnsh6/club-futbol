import type { Category } from '../../shared/types';

export type EnrollmentDraft = { principal: string; additional: string[]; shirts: Record<string, string> };

export function toEnrollmentItems(d: EnrollmentDraft) {
  const shirt = (id: string) => (d.shirts[id] ? Number(d.shirts[id]) : null);
  if (!d.principal) return [];
  return [
    { categoryId: d.principal, role: 'principal' as const, shirtNumber: shirt(d.principal) },
    ...d.additional.filter((a) => a !== d.principal).map((a) => ({ categoryId: a, role: 'adicional' as const, shirtNumber: shirt(a) })),
  ];
}

export function EnrollmentsEditor({ categories, value, onChange }: { categories: Category[]; value: EnrollmentDraft; onChange: (v: EnrollmentDraft) => void }) {
  const active = categories.filter((c) => c.active || c.id === value.principal || value.additional.includes(c.id));
  const toggle = (id: string, on: boolean) =>
    onChange({ ...value, additional: on ? [...value.additional, id] : value.additional.filter((x) => x !== id) });
  const selected = [value.principal, ...value.additional].filter(Boolean);
  return (
    <div className="full" style={{ display: 'grid', gap: 10 }}>
      <label>Categoría principal
        <select value={value.principal} onChange={(e) => onChange({ ...value, principal: e.target.value, additional: value.additional.filter((a) => a !== e.target.value) })}>
          <option value="">Sin categoría</option>
          {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <fieldset>
        <legend className="muted">Categorías adicionales en que participa</legend>
        {active.map((c) => (
          <label key={c.id} className="check">
            <input type="checkbox" aria-label={`Adicional: ${c.name}`} disabled={c.id === value.principal || !value.principal}
              checked={value.additional.includes(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
            {c.name}
          </label>
        ))}
      </fieldset>
      {selected.map((id) => (
        <label key={id}>N° de camiseta en {categories.find((c) => c.id === id)?.name}
          <input type="number" inputMode="numeric" min={0} max={999} value={value.shirts[id] ?? ''} onChange={(e) => onChange({ ...value, shirts: { ...value.shirts, [id]: e.target.value } })} />
        </label>
      ))}
    </div>
  );
}
