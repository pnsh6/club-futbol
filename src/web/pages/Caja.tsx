import FileInput from '../components/FileInput';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { addMonths, endOfMonth, expenseSchedule, type ExpenseKind, type ExpenseView, type IncomeKind, type UpcomingItem } from '../../shared/caja';
import { todayInChile } from '../../shared/dates';
import { MONTH_LONG } from '../../shared/fees';
import { ApiFailure, api, errorText } from '../api';
import MoneyInput from '../components/MoneyInput';
import { clp, dayDate, formatDate } from '../labels';
import { useAsync } from '../useAsync';
import { useToast } from '../toast';
import { BalonGira, Ocupado } from '../components/Cargando';
import { EsqueletoKpis, EsqueletoLista, EsqueletoPagina, EsqueletoPanel } from '../components/Esqueleto';

const KIND_LABEL: Record<ExpenseKind, string> = { una_vez: 'Una vez', mensual: 'Mensual', cuotas: 'En cuotas' };
const INCOME_KIND: Record<IncomeKind, string> = { auspicio: 'Auspicio', rifa: 'Rifa', aporte: 'Aporte', otro: 'Otro' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const monthName = (iso: string) => MONTH_LONG[Number(iso.slice(5, 7))];
const shortDate = (iso: string) => formatDate(iso).slice(0, 5);
const fail = (e: unknown) => (e instanceof ApiFailure ? errorText(e.code) : 'Ocurrió un error, intenta de nuevo');

export function itemLabel(u: Pick<UpcomingItem, 'description' | 'kind' | 'seq' | 'of' | 'dueOn'>): string {
  if (u.kind === 'cuotas') return `${u.description} · cuota ${u.seq} de ${u.of}`;
  if (u.kind === 'mensual') return `${u.description} · ${monthName(u.dueOn)}`;
  return u.description;
}

/** Finanzas > Caja: disponible, por pagar, movimientos del mes y gastos. */
export function CajaResumen() {
  const today = todayInChile();
  const [month, setMonth] = useState(today.slice(0, 7));
  const res = useAsync(() => api.caja.summary(month), [month]);
  const [confirmIncome, setConfirmIncome] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (res.error && !res.data) return <p className="error" role="alert">No se pudo cargar la caja.</p>;
  if (!res.data) return <><EsqueletoKpis n={2} /><EsqueletoLista filas={5} foto={false} /></>;
  const s = res.data;
  const shift = (n: number) => setMonth(addMonths(`${month}-01`, n).slice(0, 7));

  return (
    <section className="caja">
      <div className="panel caja-hero">
        <span className="caja-label">Disponible hoy</span>
        <strong className="caja-amount">{clp(s.available)}</strong>
        <div className="caja-kpis">
          <div><span className="muted small">Por pagar</span><strong className="out">{clp(s.pending)}</strong>{s.overdue > 0 && <span className="muted small">{clp(s.overdue)} atrasado</span>}</div>
          <div><span className="muted small">Queda después de pagar</span><strong className={s.after < 0 ? 'out' : 'in'}>{clp(s.after)}</strong></div>
        </div>
        {!s.opening && <p className="muted small caja-note">Falta el saldo inicial de la cuenta. Ingrésalo en <Link to="/configuracion/cuotas">Configuración › Cuotas y caja</Link> para que el disponible sea real.</p>}
      </div>

      <div className="caja-add">
        <Link data-w className="btn primary" to="/finanzas/caja/gastos/nuevo">+ Gasto</Link>
        <Link data-w className="btn" to="/finanzas/caja/ingresos/nuevo">+ Ingreso</Link>
      </div>

      <section className="panel">
        <div className="caja-head"><h2>Por pagar</h2></div>
        {s.upcoming.length === 0 ? <p className="muted">No hay pagos pendientes.</p> : (
          <ul className="plain caja-rows" aria-label="Por pagar">
            {groupOverdue(s.upcoming).map((g) => g.length > 1 ? (
              <li key={`atrasados-${g[0].expenseId}`}>
                <Link to={`/finanzas/caja/gastos/${g[0].expenseId}`} className="caja-t">
                  {g[0].description} · {g.length} {g[0].kind === 'cuotas' ? 'cuotas atrasadas' : 'meses atrasados'}
                  <small>{g[0].kind === 'cuotas' ? `Cuotas ${g[0].seq} a ${g.at(-1)!.seq}` : `${cap(monthName(g[0].dueOn))} a ${monthName(g.at(-1)!.dueOn)}`} · la primera venció {formatDate(g[0].dueOn)}</small>
                </Link>
                <span className="chip danger">{clp(g.reduce((a, u) => a + u.amount, 0))}</span>
              </li>
            ) : g.map((u) => (
              <li key={`${u.expenseId}-${u.seq}`}>
                <Link to={`/finanzas/caja/gastos/${u.expenseId}`} className="caja-t">
                  {itemLabel(u)}
                  <small>{u.overdue ? 'Venció' : 'Vence'} {dayDate(u.dueOn)}</small>
                </Link>
                {u.overdue ? <span className="chip danger">{clp(u.amount)}</span> : <span className="caja-amt">{clp(u.amount)}</span>}
              </li>
            )))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="caja-head"><h2>Movimientos de la cuenta</h2></div>
        <p className="muted small">Lo que entró y salió de la cuenta, según la fecha del pago.</p>
        <div className="month-nav">
          <button type="button" className="btn icon" aria-label="Mes anterior" onClick={() => shift(-1)}>‹</button>
          <strong>{cap(monthName(`${month}-01`))} {month.slice(0, 4)}</strong>
          <button type="button" className="btn icon" aria-label="Mes siguiente" onClick={() => shift(1)}>›</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {s.movements.length === 0 ? <p className="muted">Sin movimientos este mes.</p> : (
          <ul className="plain caja-rows" aria-label="Movimientos">
            {s.movements.map((m) => (
              <li key={`${m.kind}-${m.id ?? m.date}`}>
                <span className="caja-t">
                  {m.expenseId ? <Link to={`/finanzas/caja/gastos/${m.expenseId}`}>{m.description}</Link> : m.description}
                  <small>
                    {m.kind === 'cuotas' || m.kind === 'deudas' ? m.detail : `${dayDate(m.date)} · ${m.detail}`}
                    {m.receiptUrl && <> · <a href={m.receiptUrl} target="_blank" rel="noreferrer">comprobante</a></>}
                    {m.kind === 'ingreso' && m.id && (confirmIncome === m.id ? (
                      <> · <button type="button" className="link danger" onClick={async () => {
                        try { await api.caja.deleteIncome(m.id!); setConfirmIncome(null); setError(''); res.reload(); } catch (e) { setError(fail(e)); }
                      }}>Sí, borrar</button><button type="button" className="link" onClick={() => setConfirmIncome(null)}>No</button></>
                    ) : <> · <button data-w type="button" className="link danger" onClick={() => setConfirmIncome(m.id)}>Borrar</button></>)}
                  </small>
                </span>
                <span className={`caja-amt ${m.amount < 0 ? 'out' : 'in'}`}>{m.amount < 0 ? `−${clp(-m.amount)}` : `+${clp(m.amount)}`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="caja-head"><h2>Gastos</h2></div>
        {s.expenses.length === 0 ? <p className="muted">Aún no hay gastos registrados.</p> : (
          <ul className="plain caja-rows" aria-label="Gastos">
            {s.expenses.map((e) => (
              <li key={e.id}>
                <Link to={`/finanzas/caja/gastos/${e.id}`} className="caja-t">
                  {e.description}
                  <small>{e.categoryName} · {KIND_LABEL[e.kind]}{e.kind === 'cuotas' ? ` · ${e.paidCount} de ${e.itemCount} pagadas` : e.kind === 'mensual' ? ` · ${e.paidCount === 1 ? '1 mes pagado' : `${e.paidCount} meses pagados`}` : ''}{e.kind === 'mensual' && e.endedOn ? ' · terminado' : ''}</small>
                </Link>
                {e.remaining > 0 ? <span className="caja-amt">falta {clp(e.remaining)}</span> : <span className="chip fee-al_dia">Pagado</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

/** Formulario de nuevo gasto: una vez, mensual o en cuotas. */
export function NuevoGasto() {
  const toast = useToast();
  const today = todayInChile();
  const nav = useNavigate();
  const cats = useAsync(() => api.caja.categories(), []);
  const [f, setF] = useState({ description: '', categoryId: '', kind: 'una_vez' as ExpenseKind, amount: '', installments: '6', firstDue: today, alreadyPaid: true, paidOn: today, prevPaid: false, paidCount: '', note: '' });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const active = (cats.data?.items ?? []).filter((c) => c.active);
  const n = Number(f.installments) || 0;
  const preview = f.kind === 'cuotas' && f.amount && n >= 2 && f.firstDue
    ? expenseSchedule({ kind: 'cuotas', amount: Number(f.amount), installments: n, firstDue: f.firstDue, endedOn: null }, today)
    : [];
  // Mensual/cuotas que empezaron antes de hoy: se puede indicar hasta dónde ya se pagó.
  const past = f.kind !== 'una_vez' && Number(f.amount) > 0 && f.firstDue && (f.kind === 'mensual' || n >= 2)
    ? expenseSchedule({ kind: f.kind, amount: Number(f.amount), installments: f.kind === 'cuotas' ? n : 1, firstDue: f.firstDue, endedOn: null }, today).filter((i) => i.dueOn <= today)
    : [];
  const paidCount = f.prevPaid ? Math.min(Number(f.paidCount) || past.length, past.length) : 0;
  const paidItems = past.slice(0, paidCount);
  const itemName = (i: { seq: number; dueOn: string }) => f.kind === 'cuotas' ? `Cuota ${i.seq} (${shortDate(i.dueOn)})` : `${cap(monthName(i.dueOn))} ${i.dueOn.slice(0, 4)}`;
  const valid = f.description.trim() && f.categoryId && Number(f.amount) > 0 && f.firstDue && (f.kind !== 'cuotas' || n >= 2);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError('');
    try {
      const { id } = await api.caja.createExpense({
        description: f.description.trim(), categoryId: f.categoryId, kind: f.kind, amount: Number(f.amount),
        installments: f.kind === 'cuotas' ? n : 1, firstDue: f.firstDue,
        paidOn: f.kind === 'una_vez' && f.alreadyPaid ? f.paidOn : null, paidCount, note: f.note.trim() || null,
      });
      if (file) await api.caja.uploadDocument(id, file).catch(() => undefined);
      toast('Gasto registrado');
      nav(`/finanzas/caja/gastos/${id}`);
    } catch (err) {
      setError(fail(err));
      setSaving(false);
    }
  };

  return (
    <form className="panel caja-form" onSubmit={submit}>
      <h2>Nuevo gasto</h2>
      <label>Descripción<input value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder="Inscripción liga 2026" required /></label>
      <label>Categoría
        <select value={f.categoryId} onChange={(e) => set({ categoryId: e.target.value })} required>
          <option value="">Elegir…</option>
          {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <span className="caja-field">Tipo</span>
      <div className="segmented" role="radiogroup" aria-label="Tipo">
        {(Object.keys(KIND_LABEL) as ExpenseKind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={f.kind === k} className={f.kind === k ? 'on' : ''} onClick={() => set({ kind: k })}>{KIND_LABEL[k]}</button>
        ))}
      </div>
      <div className="row2">
        <label>{f.kind === 'mensual' ? 'Monto mensual' : f.kind === 'cuotas' ? 'Monto total' : 'Monto'}
          <MoneyInput label={f.kind === 'mensual' ? 'Monto mensual' : f.kind === 'cuotas' ? 'Monto total' : 'Monto'} value={f.amount} onChange={(v) => set({ amount: v })} />
        </label>
        {f.kind === 'cuotas' && <label>Nº de cuotas<input type="number" inputMode="numeric" min={2} max={60} value={f.installments} onChange={(e) => set({ installments: e.target.value })} /></label>}
      </div>
      <label>{f.kind === 'cuotas' ? 'Primera cuota vence' : f.kind === 'mensual' ? 'Primer mes vence' : 'Fecha'}
        <input type="date" value={f.firstDue} onChange={(e) => set({ firstDue: e.target.value })} required />
      </label>
      {f.kind === 'mensual' && <p className="muted small">Se repite el mismo día cada mes hasta que lo termines.</p>}
      {preview.length > 0 && (
        <p className="muted small">
          {preview.length} cuotas de {clp(preview[0].amount)}{preview.at(-1)!.amount !== preview[0].amount ? ` (la última de ${clp(preview.at(-1)!.amount)})` : ''}: {preview.map((p) => shortDate(p.dueOn)).join(', ')}.
        </p>
      )}
      {past.length > 0 && (
        <div className="row2">
          <label className="check"><input type="checkbox" checked={f.prevPaid} onChange={(e) => set({ prevPaid: e.target.checked })} /> Ya pagué {f.kind === 'cuotas' ? 'cuotas' : 'meses'} anteriores</label>
          {f.prevPaid && (
            <label>Pagado hasta
              <select value={String(paidCount)} onChange={(e) => set({ paidCount: e.target.value })}>
                {past.map((i) => <option key={i.seq} value={String(i.seq)}>{itemName(i)}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {paidItems.length > 0 && (
        <p className="muted small">
          Se {paidItems.length === 1 ? 'marca como pagado' : 'marcan como pagados'} {paidItems.length === 1 ? itemName(paidItems[0]) : `${itemName(paidItems[0])} a ${itemName(paidItems.at(-1)!)}`} ({paidItems.length} {f.kind === 'cuotas' ? (paidItems.length === 1 ? 'cuota' : 'cuotas') : (paidItems.length === 1 ? 'mes' : 'meses')}, {clp(paidItems.reduce((a, i) => a + i.amount, 0))}), con su fecha de vencimiento.
        </p>
      )}
      {f.kind === 'una_vez' && (
        <div className="row2">
          <label className="check"><input type="checkbox" checked={f.alreadyPaid} onChange={(e) => set({ alreadyPaid: e.target.checked })} /> Ya está pagado</label>
          {f.alreadyPaid && <label>Fecha de pago<input type="date" value={f.paidOn} onChange={(e) => set({ paidOn: e.target.value })} required /></label>}
        </div>
      )}
      <label>Nota (opcional)<input value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
      <FileInput label="Contrato o boleta (opcional)" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <Link className="btn" to="/finanzas/caja">Cancelar</Link>
        <button className="btn primary" disabled={!valid || saving}><Ocupado si={saving} texto="Guardando…">Guardar gasto</Ocupado></button>
      </div>
    </form>
  );
}

/** Detalle de un gasto: cuotas o meses, pagar, comprobantes, terminar y borrar. */
export function GastoDetalle() {
  const toast = useToast();
  const { id = '' } = useParams();
  const today = todayInChile();
  const nav = useNavigate();
  const res = useAsync(() => api.caja.expense(id), [id]);
  const [data, setData] = useState<ExpenseView | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [paidOn, setPaidOn] = useState(today);
  const [file, setFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState<'unpay' | 'delete' | null>(null);
  const [error, setError] = useState('');
  const e = data && data.id === id ? data : res.data;
  if (res.error && !e) return <p className="error">No se encontró el gasto.</p>;
  if (!e) return <EsqueletoPagina />;

  const run = async (fn: () => Promise<ExpenseView | unknown>) => {
    try {
      const r = await fn();
      if (r && typeof r === 'object' && 'items' in r) setData(r as ExpenseView);
      else res.reload();
      setError(''); setConfirm(null); setFile(null);
    } catch (err) { setError(fail(err)); }
  };
  const firstUnpaid = e.items.find((i) => !i.paidOn);
  const sel = e.items.find((i) => i.seq === (picked ?? firstUnpaid?.seq)) ?? null;
  const total = e.paid + e.remaining;
  const word = e.kind === 'mensual' ? 'mes' : 'cuota';
  const itemName = (seq: number, dueOn: string) => (e.kind === 'mensual' ? cap(monthName(dueOn)) : e.kind === 'cuotas' ? `Cuota ${seq}` : 'Pago');

  const pay = async () => {
    if (!sel) return;
    await run(async () => {
      const r = await api.caja.payItem(e.id, sel.seq, paidOn);
      const seq = sel.seq;
      toast(`Pago de ${clp(sel.amount)} registrado`, { undo: async () => setData(await api.caja.unpayItem(e.id, seq)) });
      if (file) await api.caja.uploadReceipt(e.id, sel.seq, file).then(() => api.caja.expense(e.id)).then(setData).catch(() => undefined);
      setPicked(null);
      return file ? undefined : r;
    });
  };

  return (
    <section className="caja">
      <div className="panel">
        <div className="caja-head"><h2>{e.description}</h2><span className="chip">{e.categoryName}</span></div>
        <p className="muted small">
          {e.kind === 'cuotas' ? `En cuotas · ${e.installments} de ${clp(e.items[0]?.amount ?? 0)}` : e.kind === 'mensual' ? `Mensual · ${clp(e.amount)} cada mes${e.endedOn ? ` · terminado en ${monthName(e.endedOn)}` : ''}` : `Una vez · ${formatDate(e.firstDue)}`}
          {e.note ? ` · ${e.note}` : ''}
        </p>
        {total > 0 && <div className="caja-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={e.paid}><span style={{ width: `${Math.round((e.paid / total) * 100)}%` }} /></div>}
        <p className="small"><strong>Pagado {clp(e.paid)}</strong>{e.kind !== 'mensual' ? ` de ${clp(total)}` : ''}{e.remaining > 0 ? <> · falta <strong className="out">{clp(e.remaining)}</strong></> : ''}</p>
        {e.docUrl ? <p className="small"><a href={e.docUrl} target="_blank" rel="noreferrer">{e.docName ?? 'Documento'}</a></p>
          : <FileInput label="Adjuntar contrato o boleta" className="small caja-file" accept="image/*,application/pdf" onChange={(ev) => { const fl = ev.target.files?.[0]; if (fl) run(() => api.caja.uploadDocument(e.id, fl)); }} />}
      </div>

      <section className="panel">
        <h2>{e.kind === 'mensual' ? 'Meses' : e.kind === 'cuotas' ? 'Cuotas' : 'Pago'}</h2>
        {e.items.length === 0 ? <p className="muted">El primer mes vence el {formatDate(e.firstDue)}.</p> : (
          <div className="caja-items" role="group" aria-label={e.kind === 'mensual' ? 'Meses' : 'Cuotas'}>
            {e.items.map((i) => (
              <button key={i.seq} type="button" className={`${i.paidOn ? 'paid' : i.overdue ? 'late' : ''}${sel?.seq === i.seq ? ' selected' : ''}`} aria-pressed={sel?.seq === i.seq}
                onClick={() => { setPicked(i.seq); setConfirm(null); setError(''); }}>
                <b>{e.kind === 'cuotas' ? `${i.seq} · ` : ''}{e.kind === 'mensual' ? cap(monthName(i.dueOn)) : shortDate(i.dueOn)}</b>
                {i.paidOn ? `Pagada ${shortDate(i.paidOn)}` : i.overdue ? 'Atrasada' : 'Por pagar'}
              </button>
            ))}
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {sel && !sel.paidOn && (
          <div className="pay-sheet">
            <div className="row2">
              <label>Fecha de pago<input type="date" value={paidOn} onChange={(ev) => setPaidOn(ev.target.value)} /></label>
              <FileInput label="Comprobante (opcional)" accept="image/*,application/pdf" onChange={(ev) => setFile(ev.target.files?.[0] ?? null)} />
            </div>
            <div className="actions" data-w><button type="button" className="btn primary" onClick={pay}>Pagar {itemName(sel.seq, sel.dueOn).toLowerCase() === 'pago' ? '' : `${itemName(sel.seq, sel.dueOn).toLowerCase()} · `}{clp(sel.amount)}</button></div>
          </div>
        )}
        {sel && sel.paidOn && (
          <div className="pay-sheet">
            <strong>{itemName(sel.seq, sel.dueOn)}: pagada el {formatDate(sel.paidOn)} · {clp(sel.amount)}</strong>
            <div className="actions">
              {sel.receiptUrl ? <a href={sel.receiptUrl} target="_blank" rel="noreferrer">Ver comprobante</a>
                : <FileInput label="Adjuntar comprobante" className="small caja-file" accept="image/*,application/pdf" onChange={(ev) => { const fl = ev.target.files?.[0]; if (fl) run(() => api.caja.uploadReceipt(e.id, sel.seq, fl)); }} />}
              {confirm === 'unpay'
                ? <><button type="button" className="link danger" onClick={() => run(() => api.caja.unpayItem(e.id, sel.seq))}>Sí, anular</button><button type="button" className="link" onClick={() => setConfirm(null)}>No</button></>
                : <button data-w type="button" className="link danger" onClick={() => setConfirm('unpay')}>Anular pago</button>}
            </div>
          </div>
        )}
      </section>

      <div className="actions caja-foot">
        <Link className="btn" to="/finanzas/caja">Volver</Link>
        {e.kind === 'mensual' && (e.endedOn
          ? <button data-w type="button" className="btn" onClick={() => run(() => api.caja.endExpense(e.id, null))}>Reanudar</button>
          : <button data-w type="button" className="btn" onClick={() => run(() => api.caja.endExpense(e.id, endOfMonth(today) < e.firstDue ? e.firstDue : endOfMonth(today)))}>Terminar desde el próximo {word}</button>)}
        {confirm === 'delete'
          ? <><button type="button" className="btn danger" onClick={() => run(async () => { await api.caja.deleteExpense(e.id); toast('Gasto borrado'); nav('/finanzas/caja'); })}>Sí, borrar el gasto</button><button type="button" className="btn" onClick={() => setConfirm(null)}>No</button></>
          : <button data-w type="button" className="btn danger" onClick={() => setConfirm('delete')}>Borrar gasto</button>}
      </div>
    </section>
  );
}

/** Otro ingreso: auspicio, rifa, aporte u otro. */
export function NuevoIngreso() {
  const toast = useToast();
  const today = todayInChile();
  const nav = useNavigate();
  const [f, setF] = useState({ receivedOn: today, amount: '', kind: 'auspicio' as IncomeKind, description: '' });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const valid = Number(f.amount) > 0 && f.description.trim() && f.receivedOn;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    try {
      const { id } = await api.caja.createIncome({ receivedOn: f.receivedOn, amount: Number(f.amount), kind: f.kind, description: f.description.trim() });
      if (file) await api.caja.uploadIncomeReceipt(id, file).catch(() => undefined);
      toast('Ingreso registrado');
      nav('/finanzas/caja');
    } catch (err) { setError(fail(err)); }
  };
  return (
    <form className="panel caja-form" onSubmit={submit}>
      <h2>Nuevo ingreso</h2>
      <label>Tipo
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as IncomeKind })}>
          {(Object.keys(INCOME_KIND) as IncomeKind[]).map((k) => <option key={k} value={k}>{INCOME_KIND[k]}</option>)}
        </select>
      </label>
      <label>Descripción<input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Auspicio Ferretería El Sol" required /></label>
      <div className="row2">
        <label>Monto<MoneyInput label="Monto" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></label>
        <label>Fecha<input type="date" value={f.receivedOn} onChange={(e) => setF({ ...f, receivedOn: e.target.value })} required /></label>
      </div>
      <FileInput label="Comprobante (opcional)" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <Link className="btn" to="/finanzas/caja">Cancelar</Link>
        <button className="btn primary" disabled={!valid}>Guardar ingreso</button>
      </div>
    </form>
  );
}

/** Ajustes: saldo inicial de la cuenta. */
export function OpeningPanel() {
  const res = useAsync(() => api.caja.opening(), []);
  const [f, setF] = useState<{ amount: string; asOf: string } | null>(null);
  const [msg, setMsg] = useState('');
  if (!res.data) return res.loading ? <EsqueletoPanel lineas={2} /> : null;
  const cur = f ?? { amount: res.data.opening ? String(Math.abs(res.data.opening.amount)) : '', asOf: res.data.opening?.asOf ?? todayInChile() };
  return (
    <form className="panel caja-form" onSubmit={async (e) => {
      e.preventDefault();
      try { await api.caja.saveOpening({ amount: Number(cur.amount || 0), asOf: cur.asOf }); setMsg('Saldo inicial guardado'); res.reload(); setF(null); } catch (err) { setMsg(fail(err)); }
    }}>
      <h2>Saldo inicial de la cuenta</h2>
      <p className="muted small">Lo que había en la cuenta del club al comenzar ese día. La caja cuenta los movimientos desde esa fecha.</p>
      <div className="row2">
        <label>Saldo<MoneyInput label="Saldo inicial" value={cur.amount} onChange={(v) => setF({ ...cur, amount: v })} /></label>
        <label>Fecha<input type="date" aria-label="Fecha del saldo inicial" value={cur.asOf} onChange={(e) => setF({ ...cur, asOf: e.target.value })} required /></label>
      </div>
      {msg && <p className="muted small" role="status">{msg}</p>}
      <div className="actions"><button className="btn primary">Guardar saldo</button></div>
    </form>
  );
}

/** Ajustes: categorías de gastos (agregar y renombrar). */
export function ExpenseCategoriesPanel() {
  const res = useAsync(() => api.caja.categories(), []);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState('');
  const items = res.data?.items ?? [];
  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); setError(''); setName(''); setEditing(null); res.reload(); } catch (e) { setError(fail(e)); }
  };
  return (
    <section className="panel caja-form">
      <h2>Categorías de gastos</h2>
      <ul className="plain caja-rows" aria-label="Categorías de gastos">
        {items.map((c) => (
          <li key={c.id}>
            {editing?.id === c.id ? (
              <form className="caja-inline" onSubmit={(e) => { e.preventDefault(); if (editing.name.trim()) run(() => api.caja.renameCategory(c.id, editing.name.trim())); }}>
                <input aria-label="Nombre de la categoría" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                <button className="btn">Guardar</button>
              </form>
            ) : (
              <>
                <span>{c.name}</span>
                <button type="button" className="link" onClick={() => setEditing({ id: c.id, name: c.name })}>Renombrar</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="caja-inline" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => api.caja.addCategory(name.trim())); }}>
        <input aria-label="Nueva categoría" placeholder="Nueva categoría" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={!name.trim()}>Agregar</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

/** Junta en un grupo los vencimientos atrasados de un mismo gasto (en el lugar del primero); el resto va de a uno. */
export function groupOverdue<T extends { expenseId: string; overdue: boolean }>(items: T[]): T[][] {
  const out: T[][] = [];
  const byExpense = new Map<string, T[]>();
  for (const u of items) {
    const g = u.overdue ? byExpense.get(u.expenseId) : undefined;
    if (g) { g.push(u); continue; }
    const ng = [u];
    if (u.overdue) byExpense.set(u.expenseId, ng);
    out.push(ng);
  }
  return out;
}

/** Lo que hay que pagar ya (atrasado o que vence en 7 días), cada uno con su botón Pagar. Se abre desde "Para revisar". */
export function GastosPendientes() {
  const toast = useToast();
  const today = todayInChile();
  const res = useAsync(() => api.caja.summary(), []);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  if (res.error && !res.data) return <p className="error" role="alert">No se pudo cargar la caja.</p>;
  if (!res.data) return <EsqueletoLista filas={4} foto={false} />;
  const week = addDays(today, 7);
  const items = res.data.upcoming.filter((u) => u.overdue || u.dueOn <= week);
  const overdue = items.filter((u) => u.overdue);
  const total = items.reduce((a, u) => a + u.amount, 0);
  const pay = async (u: UpcomingItem) => {
    const k = `${u.expenseId}-${u.seq}`;
    setBusy(k); setError('');
    try {
      await api.caja.payItem(u.expenseId, u.seq, today);
      toast(`Pago de ${clp(u.amount)} registrado`, { undo: async () => { await api.caja.unpayItem(u.expenseId, u.seq); res.reload(); } });
      res.reload();
    } catch (err) { setError(fail(err)); } finally { setBusy(''); }
  };
  return (
    <section className="caja">
      <header className="page-head">
        <h1>{overdue.length === items.length ? `${items.length} ${items.length === 1 ? 'gasto atrasado' : 'gastos atrasados'}` : `${items.length} ${items.length === 1 ? 'gasto por pagar' : 'gastos por pagar'}`}</h1>
      </header>
      {items.length > 0 && <p className="muted lead">Suman {clp(total)}{overdue.length && overdue.length < items.length ? ` · ${overdue.length} atrasados` : ''}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="panel">
        {items.length === 0 ? <p className="muted">Nada por pagar esta semana.</p> : (
          <ul className="plain caja-rows" aria-label="Gastos por pagar">
            {items.map((u) => (
              <li key={`${u.expenseId}-${u.seq}`}>
                <Link to={`/finanzas/caja/gastos/${u.expenseId}`} className="caja-t">
                  {itemLabel(u)}
                  <small>{u.overdue ? 'Venció' : 'Vence'} {dayDate(u.dueOn)}</small>
                </Link>
                <span className={u.overdue ? 'caja-amt out' : 'caja-amt'}>{clp(u.amount)}</span>
                <button data-w type="button" className="btn sm" disabled={!!busy} onClick={() => pay(u)} aria-label={`Pagar ${itemLabel(u)}`}>{busy === `${u.expenseId}-${u.seq}` ? <BalonGira /> : 'Pagar'}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
