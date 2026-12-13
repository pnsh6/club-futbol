import { useMemo, useState } from 'react';
import { MONTH_SHORT, allocate, openMonths, type OpenMonth } from '../../shared/fees';
import type { PaymentMethod, PlayerSeasonFees } from '../../shared/types';
import { ApiFailure, api, failureText } from '../api';
import { METHOD_LABEL, clp } from '../labels';
import MoneyInput from './MoneyInput';
import { useToast } from '../toast';
import { Ocupado } from './Cargando';

const openOf = (s: PlayerSeasonFees) => openMonths([s]);
const overdueOf = (s: PlayerSeasonFees) => (s.months ?? []).filter((m) => m.state === 'vencido').map((m) => m.month);
const sumDue = (open: OpenMonth[]) => open.reduce((a, m) => a + m.due, 0);

/**
 * Anotar un pago. Por defecto se ingresa el monto y se reparte desde el mes más antiguo que se debe
 * (lo que no alcanza a completar un mes queda como abono). También se pueden elegir los meses.
 */
export default function PaymentSheet({ playerId, seasons, today, onDone, onCancel }: {
  playerId: string; seasons: PlayerSeasonFees[]; today: string; onDone: () => void; onCancel: () => void;
}) {
  const allOpen = useMemo(() => openMonths(seasons), [seasons]);
  const payable = seasons.filter((s) => openOf(s).length > 0);
  const names = Object.fromEntries(seasons.map((s) => [s.seasonId, s.seasonName]));
  const latest = seasons[seasons.length - 1]?.seasonId;
  const overdueTotal = seasons.flatMap((s) => (s.months ?? []).filter((m) => m.state === 'vencido')).reduce((a, m) => a + m.due, 0);

  const [mode, setMode] = useState<'auto' | 'meses'>('auto');
  const initialSeason = payable.find((s) => overdueOf(s).length > 0) ?? payable[payable.length - 1];
  const [seasonId, setSeasonId] = useState(initialSeason?.seasonId ?? '');
  const season = payable.find((s) => s.seasonId === seasonId);
  const [selected, setSelected] = useState<number[]>(initialSeason ? overdueOf(initialSeason) : []);
  const [amountEdit, setAmountEdit] = useState<string | null>(null);
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>('transferencia');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const target: OpenMonth[] = mode === 'auto' ? allOpen : (season ? openOf(season).filter((m) => selected.includes(m.month)) : []);
  const suggested = mode === 'auto' ? (overdueTotal || allOpen[0]?.due || 0) : sumDue(target);
  const amount = amountEdit ?? String(suggested);
  const value = Number(amount || 0);
  const { allocations, leftover } = allocate(target, value);

  if (!allOpen.length) {
    return (
      <div className="pay-sheet">
        <p className="muted">No hay cuotas pendientes de pago.</p>
        <div className="actions"><button type="button" className="btn" onClick={onCancel}>Cerrar</button></div>
      </div>
    );
  }

  const label = (sid: string, month: number) => `${MONTH_SHORT[month]}${sid !== latest ? ` ${names[sid]}` : ''}`;
  const changeSeason = (id: string) => {
    const s = payable.find((x) => x.seasonId === id)!;
    setSeasonId(id);
    setSelected(overdueOf(s));
    setAmountEdit(null);
  };
  const toggle = (m: number) => {
    setSelected((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m].sort((a, b) => a - b)));
    setAmountEdit(null);
  };
  const canSave = value > 0 && leftover === 0 && allocations.length > 0 && !busy;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setBusy(true);
    try {
      const common = { paidOn, amount: value, method, note: note.trim() || null };
      const r = await api.fees.pay(playerId, mode === 'auto' ? common : { ...common, seasonId, months: selected });
      toast(`Pago de ${clp(value)} registrado`, { undo: async () => { await api.fees.deletePayment(r.id); onDone(); } });
      onDone();
    } catch (err) {
      setError(err instanceof ApiFailure ? failureText(err) : 'Error');
      setBusy(false);
    }
  };

  return (
    <form className="pay-sheet" onSubmit={submit}>
      <h3>Registrar pago</h3>
      {error && <p className="error" role="alert">{error}</p>}
      <label>Monto
        <MoneyInput label="Monto" value={amount} onChange={setAmountEdit} />
      </label>

      {mode === 'auto' ? (
        <p className="muted small">Se reparte desde el mes más antiguo que se debe. <button type="button" className="link" onClick={() => { setMode('meses'); setAmountEdit(null); }}>Elegir meses</button></p>
      ) : (
        <>
          {payable.length > 1 && (
            <label>Temporada
              <select value={seasonId} onChange={(e) => changeSeason(e.target.value)}>
                {payable.map((s) => <option key={s.seasonId} value={s.seasonId}>{s.seasonName}</option>)}
              </select>
            </label>
          )}
          {season && (
            <div role="group" aria-label="Meses a pagar" className="fee-months">
              {openOf(season).map((m) => (
                <label key={m.month} className={`fee-month${selected.includes(m.month) ? ' selected' : ''}`}>
                  <input type="checkbox" className="sr-only" aria-label={MONTH_SHORT[m.month]} checked={selected.includes(m.month)} onChange={() => toggle(m.month)} />
                  <span aria-hidden="true">{MONTH_SHORT[m.month]}</span>
                </label>
              ))}
            </div>
          )}
          <div className="actions">
            <button type="button" className="link" onClick={() => { setMode('auto'); setAmountEdit(null); }}>Repartir automáticamente</button>
            {season && <button type="button" className="link" onClick={() => { setSelected(openOf(season).map((m) => m.month)); setAmountEdit(null); }}>Todo el año</button>}
          </div>
        </>
      )}

      {allocations.length > 0 && (
        <div className="allocation">
          <span className="muted small">Se aplica a</span>
          <ul className="plain" aria-label="Se aplica a">
            {allocations.map((a) => {
              const due = target.find((t) => t.seasonId === a.seasonId && t.month === a.month)!.due;
              return (
                <li key={`${a.seasonId}-${a.month}`}>
                  <span>{label(a.seasonId, a.month)}</span>
                  <span>{a.full ? clp(a.amount) : `abono ${clp(a.amount)} de ${clp(due)}`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {leftover > 0 && <p className="error" role="alert">El monto supera lo que se debe en {clp(leftover)}.</p>}

      <div className="row2">
        <label>Fecha<input type="date" value={paidOn} max={today} onChange={(e) => setPaidOn(e.target.value)} required /></label>
        <label>Medio
          <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <label>Nota<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></label>
      <div className="actions">
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
        <button className="btn primary" disabled={!canSave}><Ocupado si={busy} texto="Guardando…">Guardar pago</Ocupado></button>
      </div>
    </form>
  );
}
