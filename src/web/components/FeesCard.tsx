import { useState } from 'react';
import { MONTH_SHORT } from '../../shared/fees';
import type { PlayerSeasonFees } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { METHOD_LABEL, MONTH_STATE_LABEL, clp, formatDate } from '../labels';
import { useAsync } from '../useAsync';
import PaymentSheet from './PaymentSheet';

const debtOf = (s: PlayerSeasonFees) => (s.months ?? []).filter((m) => m.state === 'vencido').reduce((a, m) => a + m.amount, 0);

/** Cuotas del jugador: meses de la temporada, deuda anterior, pagos y acciones. */
export default function FeesCard({ playerId, today, onChanged }: { playerId: string; today: string; onChanged?: () => void }) {
  const res = useAsync(() => api.fees.playerFees(playerId), [playerId]);
  const [paying, setPaying] = useState(false);
  const [month, setMonth] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [ov, setOv] = useState({ amount: '', reason: '' });
  const [error, setError] = useState('');

  if (!res.data) return <section className="panel"><p className="muted">{res.error ? 'No se pudieron cargar las cuotas.' : 'Cargando…'}</p></section>;
  const f = res.data;
  const current = f.seasons[f.seasons.length - 1];
  const previous = f.seasons.slice(0, -1).filter((s) => debtOf(s) > 0);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError('');
      setMonth(null);
      setReason('');
      setConfirmId(null);
      setOverrideOpen(false);
      setPaying(false);
      res.reload();
      onChanged?.();
    } catch (e) {
      setError(e instanceof ApiFailure ? errorText(e.code) : 'Error');
    }
  };

  if (!current) {
    return <section className="panel fees-card"><h2>Cuotas</h2><p className="muted">El jugador no está inscrito en ninguna temporada, así que no tiene cuotas que calcular.</p></section>;
  }

  const sel = current.months?.find((m) => m.month === month) ?? null;
  const statusText = f.status.status === 'atrasado' ? `Atrasado · debe ${clp(f.status.amountDue ?? 0)}` : f.status.status === 'al_dia' ? 'Al día' : 'Sin información';

  return (
    <section className="panel fees-card">
      <div className="fee-head">
        <h2>Cuotas {current.seasonName}{current.monthlyAmount !== null ? ` · ${clp(current.monthlyAmount)}/mes` : ''}</h2>
        <strong className={`fee-${f.status.status}`}>{statusText}</strong>
      </div>
      {current.override && <p className="muted small">Monto diferenciado{current.override.reason ? `: ${current.override.reason}` : ''}</p>}
      {previous.map((s) => <p key={s.seasonId} className="fee-prev">Temporada {s.seasonName}: debe {clp(debtOf(s))}</p>)}
      {error && <p className="error" role="alert">{error}</p>}

      {current.months === null ? (
        <p className="muted">La categoría del jugador no tiene monto de cuota. Configúralo en Catálogo &gt; Cuotas.</p>
      ) : (
        <>
          <div role="group" aria-label={`Meses ${current.seasonName}`} className="fee-months">
            {current.months.map((m) => (
              <button
                key={m.month}
                type="button"
                className={`fee-month ${m.state}${month === m.month ? ' selected' : ''}`}
                aria-label={`${MONTH_SHORT[m.month]}: ${MONTH_STATE_LABEL[m.state]}`}
                aria-pressed={month === m.month}
                onClick={() => { setMonth(month === m.month ? null : m.month); setReason(''); }}
              >
                {MONTH_SHORT[m.month]}<small>{m.state === 'pagado' ? '✓' : m.state === 'vencido' ? '!' : m.state === 'sin_cobro' ? '—' : '·'}</small>
              </button>
            ))}
          </div>
          <p className="fee-legend"><span>✓ pagado</span><span>! atrasado</span><span>— sin cobro</span><span>· por pagar</span></p>
          {sel && (
            <div className="pay-sheet">
              <strong>{MONTH_SHORT[sel.month]} {current.seasonName}: {MONTH_STATE_LABEL[sel.state]}</strong>
              {(sel.state === 'vencido' || sel.state === 'pendiente') && (
                <form className="row2" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) act(() => api.fees.waive(playerId, { seasonId: current.seasonId, month: sel.month, reason: reason.trim() })); }}>
                  <label>Motivo<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lesión, otro…" /></label>
                  <button className="btn" disabled={!reason.trim()}>Marcar sin cobro</button>
                </form>
              )}
              {sel.state === 'sin_cobro' && (
                <div className="actions"><button type="button" className="btn" onClick={() => act(() => api.fees.unwaive(playerId, current.seasonId, sel.month))}>Quitar sin cobro</button></div>
              )}
            </div>
          )}
        </>
      )}

      {paying ? (
        <PaymentSheet playerId={playerId} seasons={f.seasons} today={today} onCancel={() => setPaying(false)} onDone={() => act(async () => {})} />
      ) : (
        <div className="actions">
          <button type="button" className="link" aria-expanded={overrideOpen} onClick={() => { setOverrideOpen((v) => !v); setOv({ amount: current.override ? String(current.override.monthlyAmount) : '', reason: current.override?.reason ?? '' }); }}>Monto diferenciado</button>
          <button type="button" className="btn primary" onClick={() => setPaying(true)}>Registrar pago</button>
        </div>
      )}

      {overrideOpen && (
        <form className="pay-sheet" onSubmit={(e) => { e.preventDefault(); if (ov.amount) act(() => api.fees.setOverride(playerId, { seasonId: current.seasonId, monthlyAmount: Number(ov.amount), reason: ov.reason.trim() || null })); }}>
          <div className="row2">
            <label>Monto mensual<span className="money-input"><span aria-hidden="true">$</span><input inputMode="numeric" aria-label="Monto mensual" value={ov.amount} onChange={(e) => setOv({ ...ov, amount: e.target.value.replace(/\D/g, '') })} /></span></label>
            <label>Motivo<input aria-label="Motivo del monto" value={ov.reason} onChange={(e) => setOv({ ...ov, reason: e.target.value })} placeholder="Hermanos, beca…" /></label>
          </div>
          <div className="actions">
            {current.override && <button type="button" className="link danger" onClick={() => act(() => api.fees.clearOverride(playerId, current.seasonId))}>Quitar monto diferenciado</button>}
            <button className="btn primary" disabled={!ov.amount}>Guardar monto</button>
          </div>
        </form>
      )}

      {f.payments.length > 0 && (
        <>
          <h3>Pagos</h3>
          <ul className="plain payments-list">
            {f.payments.map((p) => (
              <li key={p.id}>
                <span>{formatDate(p.paidOn)} · {clp(p.amount)} · {METHOD_LABEL[p.method]} · {p.months.map((m) => MONTH_SHORT[m]).join(', ')}{f.seasons.length > 1 ? ` ${p.seasonName}` : ''}{p.note ? ` · ${p.note}` : ''}</span>
                {confirmId === p.id ? (
                  <span>
                    <button type="button" className="link danger" onClick={() => act(() => api.fees.deletePayment(p.id))}>Sí, anular</button>
                    <button type="button" className="link" onClick={() => setConfirmId(null)}>No</button>
                  </span>
                ) : (
                  <button type="button" className="link danger" onClick={() => setConfirmId(p.id)}>Anular</button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
