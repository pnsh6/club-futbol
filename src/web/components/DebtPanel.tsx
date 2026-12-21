import { useState } from 'react';
import { CONCEPT_LABEL, debtWhat } from '../../shared/reminder';
import type { DebtConcept, OldDebtView, PaymentMethod } from '../../shared/types';
import { ApiFailure, api, failureText } from '../api';
import { useCan } from '../auth';
import { METHOD_LABEL, clp, formatDate } from '../labels';
import { useToast } from '../toast';
import { Ocupado } from './Cargando';
import MoneyInput from './MoneyInput';

const CONCEPTS = Object.keys(CONCEPT_LABEL) as DebtConcept[];

export type DebtForm = { amount: string; concepts: DebtConcept[]; detail: string; dueOn: string };
export const emptyDebtForm = (): DebtForm => ({ amount: '', concepts: ['cuotas'], detail: '', dueOn: '' });
export const debtFormOf = (d: OldDebtView): DebtForm => ({ amount: String(d.amount), concepts: d.concepts, detail: d.detail ?? '', dueOn: d.dueOn ?? '' });
export const debtBody = (f: DebtForm) => ({ amount: Number(f.amount || 0), concepts: f.concepts, detail: f.detail.trim() || null, dueOn: f.dueOn || null });

const daysUntil = (iso: string, today: string) => Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000);
const fail = (e: unknown) => (e instanceof ApiFailure ? failureText(e) : 'Error');

/** Campos de una deuda: cuánto, de qué es, detalle y plazo. */
export function DebtFields({ f, set }: { f: DebtForm; set: (f: DebtForm) => void }) {
  const toggle = (c: DebtConcept) => {
    const next = f.concepts.includes(c) ? f.concepts.filter((x) => x !== c) : [...f.concepts, c];
    set({ ...f, concepts: next.length ? CONCEPTS.filter((x) => next.includes(x)) : f.concepts });
  };
  return (
    <>
      <label>¿Cuánto debe?<MoneyInput label="Monto de la deuda" value={f.amount} onChange={(v) => set({ ...f, amount: v })} /></label>
      <fieldset className="debt-concepts">
        <legend>¿De qué es?</legend>
        <div className="sort-chips" role="group" aria-label="De qué es">
          {CONCEPTS.map((c) => (
            <button key={c} type="button" aria-pressed={f.concepts.includes(c)} className={f.concepts.includes(c) ? 'on' : undefined} onClick={() => toggle(c)}>{CONCEPT_LABEL[c]}</button>
          ))}
        </div>
      </fieldset>
      <label>Detalle (opcional)<input value={f.detail} maxLength={200} onChange={(e) => set({ ...f, detail: e.target.value })} placeholder="Ej.: cuotas sep a dic 2026" /></label>
      <label>Plazo para pagar<input type="date" aria-label="Plazo para pagar" value={f.dueOn} onChange={(e) => set({ ...f, dueOn: e.target.value })} /></label>
      <p className="muted small debt-hint">Si pasa el plazo sin pagar, queda “no habilitado” para los partidos. Sin plazo, solo se le avisa.</p>
    </>
  );
}

/**
 * Deuda de una temporada anterior en Finanzas › pagos del jugador: saldo, plazo, pagos y acciones
 * (registrar pago, editar, condonar, borrar). `paying` lo controla la página para que el botón Pago de la cabecera lo abra.
 */
export function DebtPanel({ debt, today, paying, setPaying, feesLabel, onPayFees, onChanged }: {
  debt: OldDebtView; today: string; paying: boolean; setPaying: (v: boolean) => void;
  /** Si además debe cuotas de la temporada: "Cuotas 2027", para elegir a qué se abona. */
  feesLabel: string | null; onPayFees: () => void; onChanged: () => void;
}) {
  const canWrite = useCan('POST', `/debts/${debt.id}/payments`);
  const toast = useToast();
  const [mode, setMode] = useState<'ver' | 'editar' | 'condonar' | 'borrar'>('ver');
  const [form, setForm] = useState<DebtForm>(debtFormOf(debt));
  const [waive, setWaive] = useState({ amount: String(debt.waived || debt.balance), reason: debt.waivedReason ?? '' });
  const [pay, setPay] = useState({ amount: String(debt.balance), paidOn: today, method: 'transferencia' as PaymentMethod, note: '' });
  const [target, setTarget] = useState<'deuda' | 'cuotas'>('deuda');
  const [confirmPay, setConfirmPay] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      setError(''); setMode('ver'); setPaying(false); setConfirmPay(null);
      if (done) toast(done);
      onChanged();
    } catch (e) {
      setError(fail(e));
    } finally {
      setBusy(false);
    }
  };

  const left = debt.dueOn ? daysUntil(debt.dueOn, today) : null;
  const plazo = !debt.dueOn ? 'Sin plazo'
    : debt.balance === 0 ? formatDate(debt.dueOn)
    : left! < 0 ? `${formatDate(debt.dueOn)} · vencido` : left === 0 ? `${formatDate(debt.dueOn)} · vence hoy` : `${formatDate(debt.dueOn)} · faltan ${left} ${left === 1 ? 'día' : 'días'}`;
  const value = Number(pay.amount || 0);

  return (
    <section className="panel debt-card" aria-label={`Deuda ${debt.year}`}>
      <div className="fee-head">
        <h2>Deuda {debt.year}</h2>
        {debt.balance === 0 ? <span className="chip fee-al_dia">Pagada</span> : debt.overdue ? <span className="chip danger">Plazo vencido · no habilitado</span> : null}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {mode === 'editar' ? (
        <form className="pay-sheet" onSubmit={(e) => { e.preventDefault(); run(() => api.debts.update(debt.id, debtBody(form)), 'Deuda actualizada'); }}>
          <DebtFields f={form} set={setForm} />
          <div className="actions">
            <button type="button" className="btn" onClick={() => setMode('ver')}>Cancelar</button>
            <button className="btn primary" disabled={!Number(form.amount) || busy}>Guardar</button>
          </div>
        </form>
      ) : (
        <dl className="facts debt-facts">
          <div className="row"><dt>De qué es</dt><dd>{debtWhat(debt)}</dd></div>
          <div className="row"><dt>Monto</dt><dd>{clp(debt.amount)}</dd></div>
          <div className="row"><dt>Abonado</dt><dd>{clp(debt.paid)}</dd></div>
          {debt.waived > 0 && <div className="row"><dt>Condonado</dt><dd>{clp(debt.waived)}{debt.waivedReason ? ` · ${debt.waivedReason}` : ''}</dd></div>}
          <div className="row"><dt>Plazo</dt><dd className={debt.overdue ? 'fee-atrasado' : undefined}>{plazo}</dd></div>
          <div className="row debt-total"><dt>Debe</dt><dd>{clp(debt.balance)}</dd></div>
        </dl>
      )}

      {mode === 'condonar' && (
        <form className="pay-sheet" onSubmit={(e) => { e.preventDefault(); run(() => api.debts.waive(debt.id, { amount: Number(waive.amount || 0), reason: waive.reason.trim() || null }), 'Condonación guardada'); }}>
          <h3>Condonar</h3>
          <p className="muted small">Lo que el club le perdona de esta deuda. Queda registrado con el motivo.</p>
          <div className="row2">
            <label>Monto perdonado<MoneyInput label="Monto perdonado" value={waive.amount} onChange={(v) => setWaive({ ...waive, amount: v })} /></label>
            <label>Motivo<input value={waive.reason} onChange={(e) => setWaive({ ...waive, reason: e.target.value })} placeholder="Acuerdo de directiva…" /></label>
          </div>
          <div className="actions">
            {debt.waived > 0 && <button type="button" className="link danger" onClick={() => run(() => api.debts.waive(debt.id, { amount: 0, reason: null }), 'Condonación quitada')}>Quitar condonación</button>}
            <button type="button" className="btn" onClick={() => setMode('ver')}>Cancelar</button>
            <button className="btn primary" disabled={!Number(waive.amount) || !waive.reason.trim() || busy}>Condonar</button>
          </div>
        </form>
      )}

      {mode === 'borrar' && (
        <div className="pay-sheet">
          <strong>¿Borrar esta deuda{debt.payments.length ? ' y sus pagos' : ''}?</strong>
          <p className="muted small">Úsalo solo si se registró por error. Si la persona pagó o se le perdonó, usa Registrar pago o Condonar.</p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setMode('ver')}>No</button>
            <button type="button" className="btn danger" onClick={() => run(() => api.debts.remove(debt.id), 'Deuda borrada')}>Sí, borrar</button>
          </div>
        </div>
      )}

      {paying && debt.balance > 0 && (
        <form className="pay-sheet debt-pay" onSubmit={(e) => {
          e.preventDefault();
          if (target === 'cuotas') { setPaying(false); onPayFees(); return; }
          run(() => api.debts.pay(debt.id, { paidOn: pay.paidOn, amount: value, method: pay.method, note: pay.note.trim() || null }), `Pago de ${clp(value)} registrado`);
        }}>
          <h3>Registrar pago</h3>
          {feesLabel && (
            <div className="debt-target" role="radiogroup" aria-label="¿A qué se abona?">
              <span className="muted small">¿A qué se abona?</span>
              <label className={`opt${target === 'deuda' ? ' on' : ''}`}><input type="radio" name="target" checked={target === 'deuda'} onChange={() => setTarget('deuda')} />
                <span><b>Deuda {debt.year}</b><small>Debe {clp(debt.balance)}{target === 'deuda' && value > 0 && value <= debt.balance ? (value === debt.balance ? ' → queda pagada' : ` → quedará debiendo ${clp(debt.balance - value)}`) : ''}</small></span></label>
              <label className={`opt${target === 'cuotas' ? ' on' : ''}`}><input type="radio" name="target" checked={target === 'cuotas'} onChange={() => setTarget('cuotas')} />
                <span><b>{feesLabel}</b><small>Desde el mes más antiguo</small></span></label>
            </div>
          )}
          {target === 'deuda' && (
            <>
              <div className="row2">
                <label>Monto<MoneyInput label="Monto del pago" value={pay.amount} onChange={(v) => setPay({ ...pay, amount: v })} /></label>
                <label>Fecha<input type="date" value={pay.paidOn} max={today} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} required /></label>
              </div>
              {value > debt.balance && <p className="error" role="alert">El monto supera lo que debe ({clp(debt.balance)}).</p>}
              <div className="row2">
                <label>Medio
                  <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value as PaymentMethod })}>
                    {Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label>Nota<input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} placeholder="Opcional" /></label>
              </div>
              <p className="muted small">En Caja entra como “Deudas {debt.year} cobradas”, aparte de las cuotas.</p>
            </>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={() => setPaying(false)}>Cancelar</button>
            <button className="btn primary" disabled={target === 'deuda' && (!value || value > debt.balance || busy)}>
              {target === 'cuotas' ? 'Seguir' : <Ocupado si={busy} texto="Guardando…">Guardar pago</Ocupado>}
            </button>
          </div>
        </form>
      )}

      {canWrite && mode === 'ver' && !paying && (
        <div className="actions debt-actions">
          <button type="button" className="link" onClick={() => { setForm(debtFormOf(debt)); setMode('editar'); }}>Editar</button>
          {debt.balance + debt.waived > 0 && <button type="button" className="link" onClick={() => { setWaive({ amount: String(debt.waived || debt.balance), reason: debt.waivedReason ?? '' }); setMode('condonar'); }}>Condonar</button>}
          <button type="button" className="link danger" onClick={() => setMode('borrar')}>Borrar</button>
          {debt.balance > 0 && <button data-w type="button" className="btn primary" onClick={() => { setPay({ ...pay, amount: String(debt.balance) }); setTarget('deuda'); setPaying(true); }}>Registrar pago</button>}
        </div>
      )}

      {debt.payments.length > 0 && (
        <>
          <h3>Pagos de la deuda</h3>
          <ul className="plain payments-list">
            {debt.payments.map((p) => (
              <li key={p.id}>
                <span>{formatDate(p.paidOn)} · {clp(p.amount)} · {METHOD_LABEL[p.method]}{p.note ? ` · ${p.note}` : ''}</span>
                {canWrite && (confirmPay === p.id ? (
                  <span>
                    <button type="button" className="link danger" onClick={() => run(() => api.debts.deletePayment(p.id), 'Pago anulado')}>Sí, anular</button>
                    <button type="button" className="link" onClick={() => setConfirmPay(null)}>No</button>
                  </span>
                ) : <button type="button" className="link danger" onClick={() => setConfirmPay(p.id)}>Anular</button>)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Lo que ve el propio jugador: cuánto debe de la temporada anterior, lo pagado, el plazo y cómo pagar. Solo lectura. */
export function DebtCard({ debt, howToPay }: { debt: OldDebtView; howToPay: string | null }) {
  const pct = debt.amount ? Math.round(((debt.paid + debt.waived) / debt.amount) * 100) : 0;
  return (
    <section className="panel debt-card" aria-label={`Deuda temporada ${debt.year}`}>
      <div className="fee-head">
        <h2>Deuda temporada {debt.year}</h2>
        {debt.balance === 0 && <span className="chip fee-al_dia">Pagada</span>}
      </div>
      <dl className="facts debt-facts">
        <div className="row"><dt>De qué es</dt><dd>{debtWhat(debt)}</dd></div>
        <div className="row"><dt>Total</dt><dd>{clp(debt.amount)}</dd></div>
        <div className="row"><dt>Ya pagaste</dt><dd className="paid">{clp(debt.paid)}</dd></div>
        {debt.waived > 0 && <div className="row"><dt>Te perdonaron</dt><dd>{clp(debt.waived)}</dd></div>}
      </dl>
      <div className="debt-bar" role="progressbar" aria-label="Avance del pago" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
      <dl className="facts debt-facts">
        <div className="row debt-total"><dt>Te falta</dt><dd>{clp(debt.balance)}</dd></div>
        {debt.dueOn && <div className="row"><dt>Plazo</dt><dd className={debt.overdue ? 'fee-atrasado' : undefined}>{formatDate(debt.dueOn)}{debt.overdue ? ' · vencido' : ''}</dd></div>}
      </dl>
      {debt.payments.length > 0 && <p className="muted small">Tus pagos: {debt.payments.map((p) => `${formatDate(p.paidOn)} · ${clp(p.amount)}`).join(' · ')}</p>}
      {debt.balance > 0 && (
        <div className="how-to-pay">
          <strong>Cómo pagar</strong>
          <p>{howToPay ?? 'Transfiere a la cuenta del club y envía el comprobante al tesorero.'}</p>
        </div>
      )}
    </section>
  );
}

/** Aviso arriba del perfil del jugador cuando debe algo de una temporada anterior. */
export function DebtAlert({ debts }: { debts: OldDebtView[] }) {
  const owed = debts.filter((d) => d.balance > 0);
  if (!owed.length) return null;
  const total = owed.reduce((a, d) => a + d.balance, 0);
  const years = [...new Set(owed.map((d) => d.year))].join(' y ');
  const due = owed.map((d) => d.dueOn).filter((x): x is string => !!x).sort()[0];
  const overdue = owed.some((d) => d.overdue);
  return (
    <div className={`debt-alert${overdue ? ' bad' : ''}`} role="status">
      <b>Tienes una deuda de {years}: {clp(total)}</b>
      <span>{overdue ? 'Pasó el plazo: no estás habilitado para los partidos hasta que la pagues.'
        : due ? `Págala antes del ${formatDate(due)} para seguir habilitado en los partidos.` : 'Coordina el pago con el club.'}</span>
    </div>
  );
}
