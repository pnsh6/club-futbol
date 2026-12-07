import { formatPhoneInput } from '../../shared/phone';
import { formatRutInput } from '../../shared/rut';
export type GuardianDraft = { name: string; rut: string; phone: string; email: string; relation: string; isPrimary: boolean };
export const emptyGuardian = (): GuardianDraft => ({ name: '', rut: '', phone: '', email: '', relation: '', isPrimary: false });

export function GuardiansEditor({ value, onChange }: { value: GuardianDraft[]; onChange: (v: GuardianDraft[]) => void }) {
  const set = (i: number, k: keyof GuardianDraft, v: string | boolean) =>
    onChange(value.map((g, j) => (j === i ? { ...g, [k]: v } : k === 'isPrimary' && v ? { ...g, isPrimary: false } : g)));
  return (
    <div className="full" style={{ display: 'grid', gap: 12 }}>
      {value.map((g, i) => (
        <fieldset key={i} className="panel">
          <legend>Apoderado {i + 1}</legend>
          <label>Nombre *<input value={g.name} onChange={(e) => set(i, 'name', e.target.value)} /></label>
          <label>Parentesco *<input value={g.relation} onChange={(e) => set(i, 'relation', e.target.value)} placeholder="Madre, padre, tutor…" /></label>
          <label>Teléfono *<input type="tel" inputMode="tel" value={g.phone} onChange={(e) => set(i, 'phone', formatPhoneInput(e.target.value))} placeholder="+56 9 12345678" /></label>
          <label>RUT<input value={g.rut} onChange={(e) => set(i, 'rut', formatRutInput(e.target.value))} /></label>
          <label>Correo<input type="email" value={g.email} onChange={(e) => set(i, 'email', e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={g.isPrimary} onChange={(e) => set(i, 'isPrimary', e.target.checked)} /> Contacto principal</label>
          <button type="button" className="link danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>Quitar apoderado</button>
        </fieldset>
      ))}
      <button type="button" className="btn" onClick={() => onChange([...value, emptyGuardian()])}>Agregar apoderado</button>
    </div>
  );
}
