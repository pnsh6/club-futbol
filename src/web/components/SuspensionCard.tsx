import type { Suspension } from '../../shared/matches';

/** Aviso arriba del perfil del jugador suspendido: cuántas fechas le quedan y cómo se cumplen. */
export default function SuspensionCard({ suspension: s }: { suspension: Suspension }) {
  const text = s.kind === 'expulsado' ? 'Estás expulsado de la liga. Habla con el club.'
    : s.kind === 'fallo' ? 'No puedes jugar. La liga aún no define cuántas fechas son.'
      : 'No puedes jugar. Se descuenta una fecha por cada partido de tu categoría.';
  return (
    <section className="panel suspension" aria-label="Suspensión">
      <i className="red-card" aria-hidden="true" />
      <div>
        <h2>{s.kind === 'expulsado' ? 'Expulsado' : 'Suspendido'}</h2>
        <p>{text}</p>
      </div>
      {s.kind === 'fechas' && <strong><b>{s.games}</b> {s.games === 1 ? 'fecha' : 'fechas'}</strong>}
    </section>
  );
}
