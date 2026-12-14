import { useState } from 'react';
import { MONTH_SHORT } from '../../shared/fees';
import type { PlayerFees, PlayerSeasonFees } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { METHOD_LABEL, MONTH_STATE_LABEL, clp, dayDate, formatDate } from '../labels';
import { useAsync } from '../useAsync';
import MoneyInput from './MoneyInput';
import PaymentSheet from './PaymentSheet';
import { EsqueletoPanel } from './Esqueleto';

const debtOf = (s: PlayerSeasonFees) => (s.months ?? []).filter((m) => m.state === 'vencido').reduce((a, m) => a + m.amount, 0);

/** Cuotas del jugador con su propia carga de datos. */
export default function FeesCard({ playerId, today, onChanged }: { playerId: string; today: string; onChanged?: () => void }) {
  const res = useAsync(() => api.fees.playerFees(playerId), [playerId]);
  const [paying, setPaying] = useState(false);
  return <FeesPanel playerId={playerId} today={today} res={res} paying={paying} setPaying={setPaying} onChanged={onChanged} />;
}

type FeesRes = { data: PlayerFees | null; error: unknown; reload: () => void };

/** Cuotas del jugador: meses de la temporada, deuda anterior, pagos y acciones. Los datos y el formulario de pago los controla quien lo usa. */
export function FeesPanel({ playerId, today, res, paying, setPaying, onChanged }: {
  playerId: string; today: string; res: FeesRes; paying: boolean; setPaying: (v: boolean) => void; onChanged?: () => void;
}) {
  const [picked, setPicked] = useState<{ seasonId: string; month: number } | null>(null);
  const [reason, setReason] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [ov, setOv] = useState({ amount: '', reason: '' });
  const [error, setError] = useState('');

  if (!res.data) return <section className="panel">{res.error ? <p className="muted">No se pudieron cargar las cuotas.</p> : <EsqueletoPanel lineas={3} titulo={false} texto="Cargando cuotas…" />}</section>;
  const f = res.data;
  const current = f.seasons[f.seasons.length - 1];
  const previous = f.seasons.slice(0, -1).filter((s) => debtOf(s) > 0);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError('');
      setPicked(null);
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

  const canPay = f.seasons.some((s) => (s.months ?? []).some((m) => m.state === 'vencido' || m.state === 'pendiente'));

  const grid = (s: PlayerSeasonFees) => {
    const sel = picked?.seasonId === s.seasonId ? s.months?.find((m) => m.month === picked.month) ?? null : null;
    return (
      <>
        <div role="group" aria-label={`Meses ${s.seasonName}`} className="fee-months">
          {(s.months ?? []).map((m) => {
            const on = picked?.seasonId === s.seasonId && picked.month === m.month;
            return (
              <button
                key={m.month}
                type="button"
                className={`fee-month ${m.state}${on ? ' selected' : ''}`}
                aria-label={`${MONTH_SHORT[m.month]}: ${MONTH_STATE_LABEL[m.state]}${m.due > 0 && m.state !== 'pendiente' ? `, falta ${clp(m.due)}` : ''}`}
                aria-pressed={on}
                onClick={() => { setPicked(on ? null : { seasonId: s.seasonId, month: m.month }); setReason(''); }}
              >
                {MONTH_SHORT[m.month]}<small>{m.state === 'pagado' ? '✓' : m.state === 'abonado' ? '◐' : m.state === 'vencido' ? (m.paid > 0 ? '◐!' : '!') : m.state === 'sin_cobro' ? '—' : '·'}</small>
              </button>
            );
          })}
        </div>
        {sel && (
          <div className="pay-sheet">
            <strong>{MONTH_SHORT[sel.month]} {s.seasonName}: {MONTH_STATE_LABEL[sel.state]}{sel.paid > 0 && sel.state !== 'pagado' ? ` · abonado ${clp(sel.paid)}, falta ${clp(sel.due)}` : ''}</strong>
            {(sel.state === 'vencido' || sel.state === 'pendiente') && sel.paid === 0 && (
              <form className="row2" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) act(() => api.fees.waive(playerId, { seasonId: s.seasonId, month: sel.month, reason: reason.trim() })); }}>
                <label>Motivo<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lesión, otro…" /></label>
                <button className="btn" disabled={!reason.trim()}>Marcar sin cobro</button>
              </form>
            )}
            {sel.state === 'sin_cobro' && (
              <div className="actions"><button type="button" className="btn" onClick={() => act(() => api.fees.unwaive(playerId, s.seasonId, sel.month))}>Quitar sin cobro</button></div>
            )}
          </div>
        )}
      </>
    );
  };
  const statusText = f.status.status === 'atrasado' ? `Atrasado · debe ${clp(f.status.amountDue ?? 0)}` : f.status.status === 'al_dia' ? 'Al día' : 'Sin información';

  return (
    <section className="panel fees-card">
      <div className="fee-head">
        <h2>Cuotas {current.seasonName}{current.monthlyAmount !== null ? ` · ${clp(current.monthlyAmount)}/mes` : ''}</h2>
        <strong className={`fee-${f.status.status}`}>{statusText}</strong>
      </div>
      {current.override && <p className="muted small">Monto diferenciado{current.override.reason ? `: ${current.override.reason}` : ''}</p>}
      {previous.map((s) => (
        <div key={s.seasonId} className="fee-prev-season">
          <p className="fee-prev">Temporada {s.seasonName}: debe {clp(debtOf(s))}</p>
          {grid(s)}
        </div>
      ))}
      {error && <p className="error" role="alert">{error}</p>}

      {current.months === null ? (
        <p className="muted">La categoría del jugador no tiene monto de cuota. Configúralo en Catálogo &gt; Cuotas.</p>
      ) : (
        <>
          {grid(current)}
          <p className="fee-legend"><span>✓ pagado</span><span>◐ abonado</span><span>! atrasado</span><span>— sin cobro</span><span>· por pagar</span></p>
        </>
      )}

      {paying ? (
        <PaymentSheet playerId={playerId} seasons={f.seasons} today={today} onCancel={() => setPaying(false)} onDone={() => act(async () => {})} />
      ) : (
        <div className="actions">
          <button type="button" className="btn" aria-expanded={overrideOpen} onClick={() => { setOverrideOpen((v) => !v); setOv({ amount: current.override ? String(current.override.monthlyAmount) : '', reason: current.override?.reason ?? '' }); }}>Monto diferenciado</button>
          {canPay && <button data-w type="button" className="btn primary" onClick={() => setPaying(true)}>Registrar pago</button>}
        </div>
      )}

      {overrideOpen && (
        <form className="pay-sheet" onSubmit={(e) => { e.preventDefault(); if (ov.amount) act(() => api.fees.setOverride(playerId, { seasonId: current.seasonId, monthlyAmount: Number(ov.amount), reason: ov.reason.trim() || null })); }}>
          <div className="row2">
            <label>Monto mensual<MoneyInput label="Monto mensual" value={ov.amount} onChange={(v) => setOv({ ...ov, amount: v })} /></label>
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
                <span>{dayDate(p.paidOn)} · {clp(p.amount)} · {METHOD_LABEL[p.method]} · {p.allocations.map((a) => `${MONTH_SHORT[a.month]}${a.seasonId !== current.seasonId ? ` ${a.seasonName}` : ''}${a.full ? '' : ' (abono)'}`).join(', ')}{p.note ? ` · ${p.note}` : ''}</span>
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
