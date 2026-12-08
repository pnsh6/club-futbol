import { useMemo, useState } from 'react';
import { MONTH_SHORT } from '../../shared/fees';
import type { PaymentMethod, PlayerSeasonFees } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { METHOD_LABEL } from '../labels';

const unpaid = (s: PlayerSeasonFees) => (s.months ?? []).filter((m) => m.state === 'vencido' || m.state === 'pendiente');
const overdue = (s: PlayerSeasonFees) => (s.months ?? []).filter((m) => m.state === 'vencido').map((m) => m.month);

/** Formulario para anotar un pago: temporada, meses que cubre, fecha, medio y monto. */
export default function PaymentSheet({ playerId, seasons, today, onDone, onCancel }: {
  playerId: string; seasons: PlayerSeasonFees[]; today: string; onDone: () => void; onCancel: () => void;
}) {
  const payable = seasons.filter((s) => unpaid(s).length > 0);
  const initial = payable.find((s) => overdue(s).length > 0) ?? payable[payable.length - 1];
  const [seasonId, setSeasonId] = useState(initial?.seasonId ?? '');
  const season = payable.find((s) => s.seasonId === seasonId);
  const [selected, setSelected] = useState<number[]>(initial ? overdue(initial) : []);
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>('transferencia');
  const [amountEdit, setAmountEdit] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const suggested = useMemo(
    () => (season?.months ?? []).filter((m) => selected.includes(m.month)).reduce((a, m) => a + m.amount, 0),
    [season, selected],
  );
  const amount = amountEdit ?? String(suggested);

  if (!season) return <div className="pay-sheet"><p className="muted">No hay meses pendientes de pago.</p><div className="actions"><button type="button" className="btn" onClick={onCancel}>Cerrar</button></div></div>;

  const changeSeason = (id: string) => {
    const s = payable.find((x) => x.seasonId === id)!;
    setSeasonId(id);
    setSelected(overdue(s));
    setAmountEdit(null);
  };
  const toggle = (m: number) => {
    setSelected((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m].sort((a, b) => a - b)));
    setAmountEdit(null);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected.length || busy || !(Number(amount) > 0)) return;
    setBusy(true);
    try {
      await api.fees.pay(playerId, { seasonId, months: selected, paidOn, amount: Number(amount || 0), method, note: note.trim() || null });
      onDone();
    } catch (err) {
      setError(err instanceof ApiFailure ? errorText(err.code) : 'Error');
      setBusy(false);
    }
  };

  return (
    <form className="pay-sheet" onSubmit={submit}>
      <h3>Registrar pago</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {payable.length > 1 && (
        <label>Temporada
          <select value={seasonId} onChange={(e) => changeSeason(e.target.value)}>
            {payable.map((s) => <option key={s.seasonId} value={s.seasonId}>{s.seasonName}</option>)}
          </select>
        </label>
      )}
      <div role="group" aria-label="Meses a pagar" className="fee-months">
        {unpaid(season).map((m) => (
          <label key={m.month} className={`fee-month ${m.state}${selected.includes(m.month) ? ' selected' : ''}`}>
            <input type="checkbox" className="sr-only" aria-label={MONTH_SHORT[m.month]} checked={selected.includes(m.month)} onChange={() => toggle(m.month)} />
            <span aria-hidden="true">{MONTH_SHORT[m.month]}</span>
          </label>
        ))}
      </div>
      <div className="actions">
        <button type="button" className="link" onClick={() => { setSelected(unpaid(season).map((m) => m.month)); setAmountEdit(null); }}>Todo el año</button>
      </div>
      <div className="row2">
        <label>Fecha<input type="date" value={paidOn} max={today} onChange={(e) => setPaidOn(e.target.value)} required /></label>
        <label>Medio
          <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <label>Monto
        <span className="money-input"><span aria-hidden="true">$</span>
          <input inputMode="numeric" aria-label="Monto" value={amount} onChange={(e) => setAmountEdit(e.target.value.replace(/\D/g, ''))} />
        </span>
      </label>
      <label>Nota<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></label>
      <div className="actions">
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
        <button className="btn primary" disabled={!selected.length || busy || !(Number(amount) > 0)}>Guardar pago</button>
      </div>
    </form>
  );
}
