import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { marksFrom } from '../../shared/positions';
import { formatPhone } from '../../shared/phone';
import type { PlayerDetail, PlayerStatus } from '../../shared/types';
import { api, errorText, ApiFailure } from '../api';
import { DocumentsPanel } from '../components/DocumentsPanel';
import FeeSummary from '../components/FeeSummary';
import PlayerHeader from '../components/PlayerHeader';
import AccessPanel from '../components/AccessPanel';
import { pageAllowed, useCan, useMe } from '../auth';
import { whatsappUrl } from '../../shared/reminder';
import { EditIcon, InstagramIcon, PhoneIcon, StatusIcon, WhatsAppIcon } from '../components/Icons';
import { instagramUrl } from '../../shared/instagram';
import { PitchView } from '../components/PitchView';
import { clp, FEE_LABEL, FOOT_LABEL, HEALTH_LABEL, LEAVE_LABEL, STATUS_LABEL, formatDate } from '../labels';
import { useAsync } from '../useAsync';
import { useToast } from '../toast';
import { EsqueletoFicha } from '../components/Esqueleto';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === '' || value === false || value === 0) return null;
  return (
    <div className="row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

const TABS = ['Resumen', 'Documentos', 'Historial'] as const;
type Tab = (typeof TABS)[number];

function StatusForm({ detail, onDone }: { detail: PlayerDetail; onDone: () => void }) {
  const [status, setStatus] = useState<PlayerStatus>(detail.player.status);
  const [date, setDate] = useState(todayInChile());
  const [note, setNote] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [error, setError] = useState('');
  const toast = useToast();
  const reentry = detail.player.status === 'baja' && status !== 'baja';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.players.setStatus(detail.player.id, { status, date, note: note || null, leaveReason: status === 'baja' ? leaveReason || null : null });
      toast(`Estado: ${STATUS_LABEL[status].toLowerCase()}`);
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

/** Asistencia de la temporada (partidos con planilla), goles y suspensión. Si falla, no muestra nada. */
function SportsChips({ playerId }: { playerId: string }) {
  const s = useAsync(() => api.matches.sports(playerId), [playerId]);
  if (!s.data || s.data.total === 0) return s.data?.suspended ? <span className="chip money">🟥 Suspendido</span> : null;
  const d = s.data;
  return (
    <>
      <span className="chip">{d.played} de {d.total} partidos</span>
      {d.goals > 0 && <span className="chip">{d.goals === 1 ? '1 gol' : `${d.goals} goles`}</span>}
      {d.suspended && <span className="chip money">🟥 Suspendido</span>}
    </>
  );
}

export default function Ficha() {
  const { id = '' } = useParams();
  const [editingStatus, setEditingStatus] = useState(false);
  const canEditPlayers = useCan('PUT', '/players/x');
  const me = useMe();
  const isAdmin = me.role === 'admin';
  const seesPayments = pageAllowed(me.role, '/finanzas/jugadores/x');
  const [tab, setTab] = useState<Tab>('Resumen');
  const res = useAsync(() => Promise.all([api.players.get(id), api.positions.list()]), [id]);
  if (res.error) return <p className="error">No se encontró el jugador.</p>;
  if (!res.data) return <EsqueletoFicha />;
  const [d, { items: positions }] = res.data;
  const p = d.player;
  const docAlerts = d.documents.filter((x) => x.expiry === 'vencido' || x.expiry === 'por_vencer').length;
  const showGuardians = p.age < 18 && d.guardians.length > 0;
  const canEdit = canEditPlayers;

  return (
    <article className="ficha">
      <PlayerHeader
        detail={d}
        positions={positions}
        tools={canEdit && <>
          <button type="button" className={`btn icon${editingStatus ? ' on' : ''}`} aria-label="Cambiar estado" title="Cambiar estado" aria-expanded={editingStatus} onClick={() => setEditingStatus((v) => !v)}><StatusIcon /></button>
          <Link className="btn icon primary" to={`/jugadores/${p.id}/editar`} aria-label="Editar" title="Editar"><EditIcon /></Link>
        </>}
        facts={<>
          <span className={`chip status-${p.status}`}>{STATUS_LABEL[p.status]}</span>
          {(() => {
            const text = d.fee.status === 'atrasado' && d.fee.amountDue ? `Debe ${clp(d.fee.amountDue)}` : `Cuotas: ${FEE_LABEL[d.fee.status]}`;
            return seesPayments
              ? <Link className={`chip fee-${d.fee.status} chip-link`} to={`/finanzas/jugadores/${p.id}`}>{text} ›</Link>
              : <span className={`chip fee-${d.fee.status}`}>{text}</span>;
          })()}
          <span className="chip">{d.seniority.text}</span>
          <SportsChips playerId={p.id} />
          {docAlerts > 0 && <span className="chip warning">{docAlerts === 1 ? '1 documento por revisar' : `${docAlerts} documentos por revisar`}</span>}
        </>}
        actionsLabel="Contactar"
        actions={(p.phone || p.instagram) ? <>
          {p.phone && <a className="action" href={`tel:${p.phone}`}><PhoneIcon /><span>Llamar</span></a>}
          {p.phone && <a className="action" href={whatsappUrl(p.phone)} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /><span>WhatsApp</span></a>}
          {p.instagram && <a className="action" href={instagramUrl(p.instagram)} target="_blank" rel="noopener noreferrer" aria-label={`Instagram @${p.instagram}`}><InstagramIcon /><span>Instagram</span></a>}
        </> : undefined}
      />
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
            <h2>En la cancha</h2>
            {d.enrollments.current.length === 0 ? <p className="muted">Sin categorías esta temporada.</p> : (
              <ul className="plain jerseys">
                {d.enrollments.current.map((e) => (
                  <li key={e.categoryId} className="jersey-row">
                    <span className={`jersey ${e.role}`} aria-label={e.shirtNumber !== null ? `Camiseta ${e.shirtNumber}` : 'Sin número'}>{e.shirtNumber ?? '–'}</span>
                    <span><strong>{e.categoryName}</strong><br /><span className="muted small">{e.role === 'principal' ? 'Categoría principal' : 'Adicional'} · temporada {e.seasonName}</span></span>
                  </li>
                ))}
              </ul>
            )}
            <PitchView positions={positions} marks={marksFrom(p.primaryPosition, p.secondaryPositions)} />
            <dl className="facts">
              <Row label="Pie hábil" value={p.dominantFoot && FOOT_LABEL[p.dominantFoot]} />
              <Row label="Estatura y peso" value={[p.heightCm && `${p.heightCm} cm`, p.weightKg && `${p.weightKg} kg`].filter(Boolean).join(' · ')} />
            </dl>
          </section>
          <FeeSummary playerId={p.id} fee={d.fee} links={seesPayments} />
          {isAdmin && <AccessPanel playerId={p.id} inactive={p.status === 'baja'} />}
          <section className="panel">
            <h2>Datos personales</h2>
            <dl className="facts">
              <Row label="Nacimiento" value={`${formatDate(p.birthDate)} (${p.age} años)`} />
              <Row label="Apodo" value={p.nickname} />
              <Row label="Profesión u oficio" value={p.profession} />
              <Row label="Nacionalidad" value={p.nationality} />
              <Row label="Teléfono" value={p.phone ? <a href={`tel:${p.phone}`}>{formatPhone(p.phone)}</a> : <span className="muted">Sin registrar · <Link data-w to={`/jugadores/${p.id}/editar`}>Agregar</Link></span>} />
              <Row label="Correo" value={p.email && <a href={`mailto:${p.email}`}>{p.email}</a>} />
              <Row label="Dirección" value={p.address} />
            </dl>
          </section>
          <section className="panel">
            <h2>Salud y emergencia</h2>
            <dl className="facts">
              <Row label="Previsión" value={p.healthProvider && `${HEALTH_LABEL[p.healthProvider]}${p.healthProviderName && p.healthProvider !== 'fonasa' ? ` (${p.healthProviderName})` : ''}`} />
              <Row label="Seguro" value={p.hasInsurance ? 'Sí tiene' : 'No tiene'} />
            </dl>
            {p.emergencyName ? (
              <div className="emergency">
                <span><span className="muted small">Contacto de emergencia</span><br /><strong>{p.emergencyName}</strong>{p.emergencyRelation && <span className="muted"> · {p.emergencyRelation}</span>}
                  {p.emergencyPhone && <><br /><span className="muted small">{formatPhone(p.emergencyPhone)}</span></>}</span>
                {p.emergencyPhone && <a className="btn icon" href={`tel:${p.emergencyPhone}`} aria-label={`Llamar a ${p.emergencyName}`}><PhoneIcon /></a>}
              </div>
            ) : <p className="muted small">Sin contacto de emergencia · <Link data-w to={`/jugadores/${p.id}/editar`}>Agregar</Link></p>}
          </section>
          {showGuardians && (
            <section className="panel">
              <h2>Apoderados</h2>
              <ul className="plain">
                {d.guardians.map((g) => (
                  <li key={g.id}><strong>{g.name}</strong> <span className="muted">· {g.relation}{g.isPrimary ? ' · principal' : ''}</span><br /><a href={`tel:${g.phone}`}>{formatPhone(g.phone)}</a>{g.email ? ` · ${g.email}` : ''}</li>
                ))}
              </ul>
            </section>
          )}
          <p className={`consent${p.consentImage ? ' ok' : ''}`}>
            {p.consentImage
              ? <>Uso de imagen autorizado{p.consentSignedBy ? ` · firmado por ${p.consentSignedBy}` : ''}{p.consentDate ? ` el ${formatDate(p.consentDate)}` : ''}</>
              : <>Uso de imagen sin autorizar · <Link data-w to={`/jugadores/${p.id}/editar`}>Registrar</Link></>}
          </p>
        </>
      )}

      {tab === 'Documentos' && <DocumentsPanel playerId={p.id} documents={d.documents} onChange={res.reload} />}

      {tab === 'Historial' && (
        <section className="panel">
          <h2>Períodos en el club</h2>
          <ul className="plain">
            {d.periods.map((x) => (
              <li key={x.id}>{!x.leftOn && d.joinedEstimated ? <>Ingreso por confirmar{canEdit && <> · <Link data-w to={`/jugadores/${p.id}/editar`}>Indicar fecha</Link></>}</> : formatDate(x.joinedOn)} → {x.leftOn ? `${formatDate(x.leftOn)} (${LEAVE_LABEL[x.leaveReason ?? 'otro']})` : 'actualidad'}</li>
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
