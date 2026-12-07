import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { marksFrom } from '../../shared/positions';
import { formatPhone } from '../../shared/phone';
import { formatRut } from '../../shared/rut';
import type { PlayerDetail, PlayerStatus } from '../../shared/types';
import { api, errorText, ApiFailure } from '../api';
import { DocumentsPanel } from '../components/DocumentsPanel';
import { EditIcon, InstagramIcon, StatusIcon } from '../components/Icons';
import { instagramUrl } from '../../shared/instagram';
import { PitchView } from '../components/PitchView';
import { FEE_LABEL, FOOT_LABEL, HEALTH_LABEL, LEAVE_LABEL, STATUS_LABEL, formatDate } from '../labels';
import { useAsync } from '../useAsync';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === '' || value === false || value === 0) return null;
  return (
    <div className="row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

const TABS = ['Resumen', 'Salud', 'Documentos', 'Historial'] as const;
type Tab = (typeof TABS)[number];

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
      <div className="grid">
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
      </div>
      {reentry && <p className="muted">Se abrirá un nuevo período en el club.</p>}
      {error && <p className="error">{error}</p>}
      <div className="actions"><button className="btn primary">Guardar estado</button></div>
    </form>
  );
}

export default function Ficha() {
  const { id = '' } = useParams();
  const [editingStatus, setEditingStatus] = useState(false);
  const [tab, setTab] = useState<Tab>('Resumen');
  const res = useAsync(() => Promise.all([api.players.get(id), api.positions.list()]), [id]);
  if (res.error) return <p className="error">No se encontró el jugador.</p>;
  if (!res.data) return <p className="muted">Cargando…</p>;
  const [d, { items: positions }] = res.data;
  const p = d.player;
  const posName = (code: string) => positions.find((x) => x.code === code)?.name ?? code;
  const docAlerts = d.documents.filter((x) => x.expiry === 'vencido' || x.expiry === 'por_vencer').length;
  const principal = d.enrollments.current.find((e) => e.role === 'principal');
  const subtitle = [
    p.primaryPosition && posName(p.primaryPosition),
    `${p.age} años`,
    principal && `${principal.categoryName}${principal.shirtNumber !== null ? ` · #${principal.shirtNumber}` : ''}`,
  ].filter(Boolean).join(' · ');

  return (
    <article className="ficha">
      <header className="panel ficha-head">
        {p.photoUrl ? <img className="photo" src={p.photoUrl} alt={`Foto de ${p.firstNames}`} /> : <span className="photo placeholder" aria-hidden="true">{p.firstNames[0]}</span>}
        <div className="ficha-id">
          <h1>{p.firstNames} {p.lastNames}</h1>
          <p className="muted small">{subtitle}</p>
          <p className="muted small">RUT {formatRut(p.rut)}</p>
        </div>
        <div className="ficha-tools">
          <button type="button" className={`btn icon${editingStatus ? ' on' : ''}`} aria-label="Cambiar estado" title="Cambiar estado" aria-expanded={editingStatus} onClick={() => setEditingStatus((v) => !v)}><StatusIcon /></button>
          <Link className="btn icon primary" to={`/jugadores/${p.id}/editar`} aria-label="Editar" title="Editar"><EditIcon /></Link>
        </div>
        <div className="ficha-facts">
          <span className={`chip status-${p.status}`}>{STATUS_LABEL[p.status]}</span>
          <span className={`chip fee-${d.fee.status}`}>Cuotas: {FEE_LABEL[d.fee.status]}{d.fee.amountDue ? ` · debe $${d.fee.amountDue.toLocaleString('es-CL')}` : ''}</span>
          <span className="chip">{d.seniority.text}</span>
        </div>
      </header>
      {editingStatus && <StatusForm detail={d} onDone={() => { setEditingStatus(false); res.reload(); }} />}

      <div className="segmented tabs" role="tablist" aria-label="Secciones de la ficha">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t}{t === 'Documentos' && docAlerts > 0 && <span className="badge">{docAlerts}</span>}
          </button>
        ))}
      </div>

      {tab === 'Resumen' && (
        <>
          <section className="panel">
            <div className="two-col">
              <PitchView positions={positions} marks={marksFrom(p.primaryPosition, p.secondaryPositions)} />
              <div>
                <h2>Categorías{d.enrollments.current[0] ? ` ${d.enrollments.current[0].seasonName}` : ''}</h2>
                {d.enrollments.current.length === 0 ? <p className="muted">Sin categorías esta temporada.</p> : (
                  <ul className="plain">
                    {d.enrollments.current.map((e) => (
                      <li key={e.categoryId}>{e.categoryName} <span className={`chip ${e.role}`}>{e.role === 'principal' ? 'Principal' : 'Adicional'}</span>{e.shirtNumber !== null && <span className="muted"> · #{e.shirtNumber}</span>}</li>
                    ))}
                  </ul>
                )}
                <dl>
                  <Row label="Secundarias" value={p.secondaryPositions.map(posName).join(', ')} />
                  <Row label="Pie hábil" value={p.dominantFoot && FOOT_LABEL[p.dominantFoot]} />
                </dl>
              </div>
            </div>
          </section>
          <section className="panel">
            <h2>Contacto</h2>
            <dl>
              <Row label="Teléfono" value={p.phone ? <a href={`tel:${p.phone}`}>{formatPhone(p.phone)}</a> : <span className="muted">Sin registrar · <Link to={`/jugadores/${p.id}/editar`}>Agregar</Link></span>} />
              <Row label="Instagram" value={p.instagram && <a className="ig-link" href={instagramUrl(p.instagram)} target="_blank" rel="noopener noreferrer"><InstagramIcon />@{p.instagram}</a>} />
              <Row label="Correo" value={p.email && <a href={`mailto:${p.email}`}>{p.email}</a>} />
              <Row label="Dirección" value={p.address} />
              <Row label="Nacimiento" value={formatDate(p.birthDate)} />
              <Row label="Profesión u oficio" value={p.profession} />
              <Row label="Nacionalidad" value={p.nationality} />
            </dl>
          </section>
          {d.guardians.length > 0 && (
            <section className="panel">
              <h2>Apoderados</h2>
              <ul className="plain">
                {d.guardians.map((g) => (
                  <li key={g.id}><strong>{g.name}</strong> <span className="muted">· {g.relation}{g.isPrimary ? ' · principal' : ''}</span><br /><a href={`tel:${g.phone}`}>{formatPhone(g.phone)}</a>{g.email ? ` · ${g.email}` : ''}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {tab === 'Salud' && (
        <>
          <section className="panel">
            <h2>Físico y salud</h2>
            <dl>
              <Row label="Estatura" value={p.heightCm && `${p.heightCm} cm`} />
              <Row label="Peso" value={p.weightKg && `${p.weightKg} kg`} />
              <Row label="Previsión" value={p.healthProvider && `${HEALTH_LABEL[p.healthProvider]}${p.healthProviderName && p.healthProvider !== 'fonasa' ? ` (${p.healthProviderName})` : ''}`} />
              <Row label="Grupo sanguíneo" value={p.bloodType} />
              <Row label="Alergias y condiciones" value={p.allergies} />
              <Row label="Seguro" value={p.hasInsurance ? [p.insuranceCompany, p.insurancePolicy && `póliza ${p.insurancePolicy}`, p.insuranceCoverage, p.insuranceValidUntil && `hasta ${formatDate(p.insuranceValidUntil)}`].filter(Boolean).join(' · ') || 'Sí' : 'No tiene'} />
              <Row label="Emergencia" value={p.emergencyName && <>{p.emergencyName}{p.emergencyRelation ? ` (${p.emergencyRelation})` : ''}{p.emergencyPhone && <> · <a href={`tel:${p.emergencyPhone}`}>{formatPhone(p.emergencyPhone)}</a></>}</>} />
            </dl>
          </section>
          <section className="panel">
            <h2>Consentimiento</h2>
            <dl>
              <Row label="Datos de salud" value={p.consentHealth ? 'Autorizado' : 'No autorizado'} />
              <Row label="Uso de imagen" value={p.consentImage ? 'Autorizado' : 'No autorizado'} />
              <Row label="Firmado por" value={p.consentSignedBy && `${p.consentSignedBy}${p.consentDate ? `, ${formatDate(p.consentDate)}` : ''}`} />
            </dl>
          </section>
        </>
      )}

      {tab === 'Documentos' && <DocumentsPanel playerId={p.id} documents={d.documents} onChange={res.reload} />}

      {tab === 'Historial' && (
        <section className="panel">
          <h2>Períodos en el club</h2>
          <ul className="plain">
            {d.periods.map((x) => (
              <li key={x.id}>{formatDate(x.joinedOn)} → {x.leftOn ? `${formatDate(x.leftOn)} (${LEAVE_LABEL[x.leaveReason ?? 'otro']})` : 'actualidad'}</li>
            ))}
          </ul>
          {d.enrollments.history.length > 0 && (
            <>
              <h2>Temporadas anteriores</h2>
              <ul className="plain">
                {d.enrollments.history.map((h) => (
                  <li key={h.seasonId}><strong>{h.seasonName}:</strong> {h.items.map((e) => `${e.categoryName}${e.role === 'principal' ? ' (principal)' : ''}`).join(', ')}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </article>
  );
}
