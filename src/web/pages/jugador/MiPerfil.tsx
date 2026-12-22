import { formatPhone } from '../../../shared/phone';
import { formatRut } from '../../../shared/rut';
import { api } from '../../api';
import { useMe } from '../../auth';
import FeeSummary from '../../components/FeeSummary';
import { DebtCard } from '../../components/DebtPanel';
import PlayerHeader from '../../components/PlayerHeader';
import SeasonStats from '../../components/SeasonStats';
import SuspensionCard from '../../components/SuspensionCard';
import { DOC_LABEL, EXPIRY_LABEL, formatDate } from '../../labels';
import { Link } from 'react-router';
import { useAsync } from '../../useAsync';
import { EsqueletoFicha } from '../../components/Esqueleto';

/** Perfil propio del jugador, solo lectura: su temporada, sus cuotas y sus datos. */
export default function MiPerfil() {
  const me = useMe();
  const id = me.playerId ?? '';
  const res = useAsync(() => Promise.all([api.players.get(id), api.positions.list(), api.matches.sports(id).catch(() => null), api.fees.playerFees(id).catch(() => null)]), [id]);
  if (res.loading) return <EsqueletoFicha />;
  if (res.error || !res.data) return <p className="error">No se pudo cargar tu perfil.</p>;
  const [d, pos, sp, fees] = res.data;
  const debts = fees?.debts ?? [];
  const p = d.player;
  return (
    <section className="mi-perfil">
      {sp?.suspension && <SuspensionCard suspension={sp.suspension} />}
      {debts.filter((x) => x.balance > 0).map((x) => <DebtCard key={x.id} debt={x} howToPay={fees?.howToPay ?? null} />)}
      <PlayerHeader detail={d} positions={pos.items} />
      {sp && <SeasonStats stats={sp} />}
      <FeeSummary playerId={p.id} fee={d.fee} debtLine={false} />
      {debts.filter((x) => x.balance === 0).map((x) => (
        <section key={x.id} className="panel debt-done" aria-label={`Deuda ${x.year}`}><h2>Deuda {x.year}</h2><span className="chip fee-al_dia">Pagada</span></section>
      ))}
      <h2 className="sec">Mis datos</h2>
      <div className="panel">
        {d.proposal && <p className="muted small">El club está revisando lo que indicaste: {[pos.items.find((x) => x.code === d.proposal!.position)?.name, d.proposal.joinedYear && `en el club desde ${d.proposal.joinedYear}`].filter(Boolean).join(' · ')}.</p>}
        <dl className="facts">
          <div className="row"><dt>RUT</dt><dd>{formatRut(p.rut)}</dd></div>
          <div className="row"><dt>Nacimiento</dt><dd>{formatDate(p.birthDate)}</dd></div>
          <div className="row"><dt>Antigüedad</dt><dd>{d.joinedEstimated ? 'Por confirmar' : d.seniority.text.replace(/ en el club, en .*$/, '')}</dd></div>
          <div className="row"><dt>Teléfono</dt><dd>{p.phone ? formatPhone(p.phone) : '—'}</dd></div>
          <div className="row"><dt>Correo</dt><dd>{p.email ?? '—'}</dd></div>
          <div className="row"><dt>Instagram</dt><dd>{p.instagram ? `@${p.instagram}` : '—'}</dd></div>
          <div className="row"><dt>Dirección</dt><dd>{p.address ?? '—'}</dd></div>
          <div className="row"><dt>Emergencia</dt><dd>{p.emergencyName ? `${p.emergencyName}${p.emergencyPhone ? ` · ${formatPhone(p.emergencyPhone)}` : ''}` : '—'}</dd></div>
          <div className="row"><dt>Seguro</dt><dd>{p.hasInsurance ? 'Sí' : 'No'}</dd></div>
          <div className="row"><dt>Documentos</dt><dd>{d.documents.length ? d.documents.map((x) => `${DOC_LABEL[x.docType]}: ${EXPIRY_LABEL[x.expiry].toLowerCase()}${x.expiresOn ? ` (${formatDate(x.expiresOn)})` : ''}`).join(' · ') : '—'}</dd></div>
        </dl>
        <Link className="btn wide" to="/mi-perfil/editar">Editar mis datos</Link>
      </div>
      <p className="muted small" style={{ textAlign: 'center' }}>Si tu nombre, RUT o fecha de nacimiento están malos, avísale al secretario.</p>
    </section>
  );
}
