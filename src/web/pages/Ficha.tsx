import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { marksFrom } from '../../shared/positions';
import { formatRut } from '../../shared/rut';
import type { PlayerDetail, PlayerStatus } from '../../shared/types';
import { api, errorText, ApiFailure } from '../api';
import { DocumentsPanel } from '../components/DocumentsPanel';
import { PitchView } from '../components/PitchView';
import { FEE_LABEL, FOOT_LABEL, HEALTH_LABEL, LEAVE_LABEL, STATUS_LABEL, formatDate } from '../labels';
import { useAsync } from '../useAsync';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="row">
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  );
}

function StatusForm({ detail, onDone }: { detail: PlayerDetail; onDone: () => void }) {
  const [status, setStatus] = useState<PlayerStatus>(detail.player.status);
  const [date, setDate] = useState(todayInChile());
  const [note, setNote] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [error, setError] = useState('');
  const reentry = detail.player.status === 'baja' && status !== 'baja';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.players.setStatus(detail.player.id, { status, date, note: note || null, leaveReason: status === 'baja' ? leaveReason || null : null });
      onDone();
    } catch (err) {
      setError(err instanceof ApiFailure ? errorText(err.code) : 'Error');
    }
  };
  return (
    <form className="panel" onSubmit={submit}>
      <h3>Cambiar estado</h3>
      <label>Estado
        <select value={status} onChange={(e) => setStatus(e.target.value as PlayerStatus)}>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>{status === 'baja' ? 'Fecha de salida' : reentry ? 'Fecha de reingreso' : 'Fecha'}
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>
      {status === 'baja' && (
        <label>Motivo de salida
          <select value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} required>
            <option value="">Elegir…</option>
            {Object.entries(LEAVE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      )}
      <label>Nota<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {reentry && <p className="muted">Se abrirá un nuevo período en el club.</p>}
      {error && <p className="error">{error}</p>}
      <div className="actions"><button className="btn primary">Guardar estado</button></div>
    </form>
  );
}

export default function Ficha() {
  const { id = '' } = useParams();
  const [editingStatus, setEditingStatus] = useState(false);
  const res = useAsync(() => Promise.all([api.players.get(id), api.positions.list()]), [id]);
  if (res.error) return <p className="error">No se encontró el jugador.</p>;
  if (!res.data) return <p className="muted">Cargando…</p>;
  const [d, { items: positions }] = res.data;
  const p = d.player;
  const posName = (code: string) => positions.find((x) => x.code === code)?.name ?? code;

  return (
    <article className="ficha">
      <header className="ficha-head">
        {p.photoUrl ? <img className="photo" src={p.photoUrl} alt={`Foto de ${p.firstNames}`} /> : <span className="photo placeholder" aria-hidden="true">{p.firstNames[0]}</span>}
        <div>
          <h1>{p.firstNames} {p.lastNames}</h1>
          <p className="muted">{formatRut(p.rut)} · {p.age} años · <span className={`chip status-${p.status}`}>{STATUS_LABEL[p.status]}</span></p>
          <p>{d.seniority.text}</p>
          <p className={`fee fee-${d.fee.status}`}>Cuotas: {FEE_LABEL[d.fee.status]}{d.fee.amountDue ? ` · debe $${d.fee.amountDue.toLocaleString('es-CL')}` : ''}{d.fee.lastPaymentOn ? ` · último pago ${formatDate(d.fee.lastPaymentOn)}` : ''}</p>
        </div>
        <div className="actions">
          <button type="button" className="btn" onClick={() => setEditingStatus((v) => !v)}>Cambiar estado</button>
          <Link className="btn primary" to={`/jugadores/${p.id}/editar`}>Editar</Link>
        </div>
      </header>
      {editingStatus && <StatusForm detail={d} onDone={() => { setEditingStatus(false); res.reload(); }} />}

      <section className="panel">
        <h2>Deportivo</h2>
        <div className="two-col">
          <PitchView positions={positions} marks={marksFrom(p.primaryPosition, p.secondaryPositions)} />
          <dl>
            <Row label="Posición principal" value={p.primaryPosition && posName(p.primaryPosition)} />
            <Row label="Secundarias" value={p.secondaryPositions.map(posName).join(', ')} />
            <Row label="Pie hábil" value={p.dominantFoot && FOOT_LABEL[p.dominantFoot]} />
            <Row label="N° inscripción en la liga" value={p.leagueRegistrationNo} />
          </dl>
        </div>
      </section>

      <section className="panel">
        <h2>Categorías</h2>
        {d.enrollments.current.length === 0 ? <p className="muted">Sin categorías en la temporada actual.</p> : (
          <ul className="plain">
            {d.enrollments.current.map((e) => (
              <li key={e.categoryId}>{e.categoryName} <span className={`chip ${e.role}`}>{e.role === 'principal' ? 'Principal' : 'Adicional'}</span>{e.shirtNumber !== null && ` · dorsal ${e.shirtNumber}`}</li>
            ))}
          </ul>
        )}
        {d.enrollments.history.length > 0 && (
          <details>
            <summary>Temporadas anteriores</summary>
            <ul className="plain">
              {d.enrollments.history.map((h) => (
                <li key={h.seasonId}><strong>{h.seasonName}:</strong> {h.items.map((e) => `${e.categoryName}${e.role === 'principal' ? ' (principal)' : ''}`).join(', ')}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="panel">
        <h2>Identidad y contacto</h2>
        <dl>
          <Row label="Fecha de nacimiento" value={formatDate(p.birthDate)} />
          <Row label="Nacionalidad" value={p.nationality} />
          <Row label="Teléfono" value={p.phone} />
          <Row label="Correo" value={p.email} />
          <Row label="Dirección" value={p.address} />
        </dl>
      </section>

      <section className="panel">
        <h2>Físico y salud</h2>
        <dl>
          <Row label="Estatura" value={p.heightCm && `${p.heightCm} cm`} />
          <Row label="Peso" value={p.weightKg && `${p.weightKg} kg`} />
          <Row label="Previsión" value={p.healthProvider && `${HEALTH_LABEL[p.healthProvider]}${p.healthProviderName ? ` (${p.healthProviderName})` : ''}`} />
          <Row label="Grupo sanguíneo" value={p.bloodType} />
          <Row label="Seguro" value={p.hasInsurance ? [p.insuranceCompany, p.insurancePolicy && `póliza ${p.insurancePolicy}`, p.insuranceCoverage, p.insuranceValidUntil && `vigente hasta ${formatDate(p.insuranceValidUntil)}`].filter(Boolean).join(' · ') : 'No tiene'} />
          <Row label="Alergias y condiciones" value={p.allergies} />
          <Row label="Contacto de emergencia" value={p.emergencyName && `${p.emergencyName} (${p.emergencyRelation ?? ''}) ${p.emergencyPhone ?? ''}`} />
        </dl>
      </section>

      {d.guardians.length > 0 && (
        <section className="panel">
          <h2>Apoderados</h2>
          <ul className="plain">
            {d.guardians.map((g) => (
              <li key={g.id}><strong>{g.name}</strong> · {g.relation} · {g.phone}{g.email ? ` · ${g.email}` : ''}{g.isPrimary ? ' · contacto principal' : ''}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <h2>Consentimiento</h2>
        <dl>
          <Row label="Datos de salud" value={p.consentHealth ? 'Autorizado' : 'No autorizado'} />
          <Row label="Uso de imagen" value={p.consentImage ? 'Autorizado' : 'No autorizado'} />
          <Row label="Firmado por" value={p.consentSignedBy && `${p.consentSignedBy}, ${formatDate(p.consentDate)}`} />
        </dl>
      </section>

      <section className="panel">
        <h2>Períodos en el club</h2>
        <ul className="plain">
          {d.periods.map((x) => (
            <li key={x.id}>{formatDate(x.joinedOn)} → {x.leftOn ? `${formatDate(x.leftOn)} (${LEAVE_LABEL[x.leaveReason ?? 'otro']})` : 'actualidad'}</li>
          ))}
        </ul>
      </section>

      <DocumentsPanel playerId={p.id} documents={d.documents} onChange={res.reload} />
    </article>
  );
}
