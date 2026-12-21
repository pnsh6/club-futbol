import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { seasonYear } from '../../shared/eligibility';
import { formatRut } from '../../shared/rut';
import { debtWhat } from '../../shared/reminder';
import type { PlayerListItem } from '../../shared/types';
import { ApiFailure, api, failureText } from '../api';
import { useCan } from '../auth';
import { DebtFields, debtBody, emptyDebtForm, type DebtForm } from '../components/DebtPanel';
import { EsqueletoLista, EsqueletoPanel } from '../components/Esqueleto';
import { Ocupado } from '../components/Cargando';
import { CategoryTabs } from '../components/CategoryTabs';
import { searchKey } from '../../shared/search';
import { clp, formatDate } from '../labels';
import { useToast } from '../toast';
import { useAsync } from '../useAsync';

/** Año de las deudas que se cargan: el anterior a la temporada actual (2027 → 2026). */
export function useDebtYear(): number | null {
  const seasons = useAsync(() => api.seasons.list(), []);
  if (!seasons.data) return null;
  const cur = seasons.data.items.find((s) => s.isCurrent);
  const y = seasonYear(cur?.name);
  return y === null ? new Date().getFullYear() - 1 : y - 1;
}

/** Recuadro de Finanzas › Jugadores que lleva a las deudas del año anterior. */
export function DeudasRecuadro() {
  const year = useDebtYear();
  const res = useAsync(() => (year === null ? Promise.resolve(null) : api.debts.list(year)), [year]);
  if (year === null || !res.data) return null;
  const s = res.data.summary;
  return (
    <Link to="/finanzas/deudas" className="panel debt-box">
      <i aria-hidden="true">📒</i>
      <span className="t">
        <b>Deudas {year}</b>
        <span className="muted small">{res.data.items.length === 0 ? 'Aún no hay deudas registradas'
          : s.owing === 0 ? 'Todas pagadas' : `${s.owing === 1 ? '1 persona debe' : `${s.owing} personas deben`} · ${clp(s.pending)} por cobrar`}</span>
      </span>
      <span className="go">{res.data.items.length === 0 ? 'Registrar ›' : 'Ver ›'}</span>
    </Link>
  );
}

type Estado = 'deben' | 'vencidas' | 'pagadas' | 'todas';
const ESTADOS: [Estado, string][] = [['deben', 'Deben'], ['vencidas', 'Plazo vencido'], ['pagadas', 'Pagadas'], ['todas', 'Todas']];
type OrdenDeuda = 'monto' | 'az';
const ORDENES: [OrdenDeuda, string][] = [['monto', 'Mayor deuda'], ['az', 'A-Z']];
const SIN_CAT = 'sin';

/** Finanzas › Deudas del año anterior: cuánto falta por cobrar, quién debe y acceso a registrar. */
export function Deudas() {
  const year = useDebtYear();
  const canWrite = useCan('POST', '/debts');
  const res = useAsync(() => (year === null ? Promise.resolve(null) : api.debts.list(year)), [year]);
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState<Estado>('deben');
  const [orden, setOrden] = useState<OrdenDeuda>('monto');
  const [cat, setCat] = useState('');
  if (year === null || (!res.data && !res.error)) return <EsqueletoLista texto="Cargando deudas…" />;
  if (res.error || !res.data) return <p className="error">No se pudieron cargar las deudas.</p>;
  const all = res.data.items;
  // Pestañas solo con las categorías que tienen deudas (y "Sin categoría" si hay alguien sin inscribir).
  const cats = [...new Map(all.filter((d) => d.categoryId).map((d) => [d.categoryId!, { id: d.categoryId!, name: d.categoryName! }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (all.some((d) => !d.categoryId)) cats.push({ id: SIN_CAT, name: 'Sin categoría' });
  const catValue = cats.some((c) => c.id === cat) ? cat : '';
  const key = searchKey(q);
  const inCat = all.filter((d) => !catValue || (catValue === SIN_CAT ? !d.categoryId : d.categoryId === catValue));
  const found = key ? inCat.filter((d) => searchKey(`${d.fullName} ${d.rut}`).includes(key)) : inCat;
  const shown = found.filter((d) => estado === 'todas' || (estado === 'pagadas' ? d.balance === 0 : estado === 'vencidas' ? d.overdue : d.balance > 0));
  const sorted = orden === 'az' ? [...shown].sort((a, b) => a.shortName.localeCompare(b.shortName, 'es')) : shown;
  // El resumen sigue a la categoría elegida: así se ve cuánto debe cada serie.
  const s = {
    total: inCat.reduce((a, d) => a + d.amount, 0), paid: inCat.reduce((a, d) => a + d.paid, 0), waived: inCat.reduce((a, d) => a + d.waived, 0),
    pending: inCat.reduce((a, d) => a + d.balance, 0), owing: inCat.filter((d) => d.balance > 0).length,
  };
  const pct = s.total ? Math.round(((s.paid + s.waived) / s.total) * 100) : 0;
  const count = (k: Estado) => found.filter((d) => k === 'todas' || (k === 'pagadas' ? d.balance === 0 : k === 'vencidas' ? d.overdue : d.balance > 0)).length;
  const vacio = estado === 'pagadas' ? 'Nadie ha pagado todavía.' : estado === 'vencidas' ? 'Nadie tiene el plazo vencido.' : estado === 'deben' ? 'Nadie debe.' : 'No hay deudas.';
  return (
    <section className="deudas">
      <div className="page-head"><h1>Deudas {year}</h1></div>
      <p className="muted small">Lo que quedó debiendo cada persona de la temporada {year}. No impide inscribirse en {year + 1}; si pasa el plazo sin pagar, queda no habilitada para los partidos.</p>
      {all.length > 0 && <CategoryTabs cats={cats} value={catValue} onChange={setCat} allowAll />}
      <div className="panel debt-summary">
        <div className="debt-total-row"><span>Por cobrar{catValue ? ` · ${cats.find((c) => c.id === catValue)?.name}` : ''}</span><b>{clp(s.pending)}</b></div>
        <div className="debt-bar" role="progressbar" aria-label="Cobrado" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
        <small className="muted">Cobrado {clp(s.paid)} de {clp(s.total)}{s.waived ? ` · condonado ${clp(s.waived)}` : ''} · {s.owing === 1 ? '1 persona debe' : `${s.owing} personas deben`}</small>
      </div>
      {canWrite && <div className="actions debt-new"><Link className="btn primary" to="/finanzas/deudas/nueva">+ Registrar deuda</Link></div>}
      {all.length === 0 ? (
        <div className="panel"><p className="muted">Aún no hay deudas de {year}. Regístralas una por una; si la persona no está en la app, se crea ahí mismo.</p></div>
      ) : (
        <>
          <div className="search-row">
            <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="sort-chips" role="radiogroup" aria-label="Estado">
            {ESTADOS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={estado === k} className={estado === k ? 'on' : undefined} onClick={() => setEstado(k)}>{label} · {count(k)}</button>
            ))}
          </div>
          <div className="sort-chips" role="radiogroup" aria-label="Orden">
            {ORDENES.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={orden === k} className={orden === k ? 'on' : undefined} onClick={() => setOrden(k)}>{label}</button>
            ))}
          </div>
          {sorted.length === 0 ? (
            <div className="panel"><p className="muted">{key ? `Nadie coincide con “${q.trim()}”.` : vacio}</p></div>
          ) : (
            <ul className="cards" aria-label={`Deudas ${year}`}>
              {sorted.map((d) => (
                <li key={d.id}>
                  <Link to={`/finanzas/jugadores/${d.playerId}`} className={`card${d.balance === 0 ? ' paid' : ''}`}>
                    <span className="avatar placeholder" aria-hidden="true">{d.fullName[0]}</span>
                    <span className="card-body">
                      <strong title={d.fullName}>{d.shortName}</strong>
                      <span className="muted small">{!catValue ? `${d.categoryName ?? 'Sin categoría'} · ` : ''}{d.balance === 0 ? `Pagada${d.lastPaidOn ? ` el ${formatDate(d.lastPaidOn)}` : ''}`
                        : `${debtWhat(d)}${d.paid ? ` · abonó ${clp(d.paid)} de ${clp(d.amount)}` : ''}${d.dueOn ? ` · plazo ${formatDate(d.dueOn).slice(0, 5)}` : ''}`}</span>
                    </span>
                    <span className="card-flags">
                      {d.balance === 0 ? <span className="chip fee-al_dia">Pagada</span> : <span className="chip old-debt">{clp(d.balance)}</span>}
                      {d.overdue && <span className="chip danger">Plazo vencido</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

type NewPlayer = { firstNames: string; lastNames: string; rut: string; birthDate: string; phone: string };

/** Registrar la deuda de una persona: se busca por nombre o RUT; si no está, se crea con lo mínimo. */
export function NuevaDeuda() {
  const year = useDebtYear();
  const nav = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [picked, setPicked] = useState<PlayerListItem | null>(null);
  const [creating, setCreating] = useState<NewPlayer | null>(null);
  const [f, setF] = useState<DebtForm>(emptyDebtForm());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const found = useAsync(() => (debounced.length >= 2 && !picked && !creating ? api.players.list({ q: debounced, status: 'todos' }) : Promise.resolve({ items: [] as PlayerListItem[] })), [debounced, picked, creating]);
  if (year === null) return <EsqueletoPanel lineas={4} />;

  const startCreate = () => {
    const words = q.trim().split(/\s+/).filter(Boolean);
    const looksRut = /^[\d.]+-?[\dkK]?$/.test(q.trim());
    setCreating({ firstNames: looksRut ? '' : words.slice(0, 1).join(' '), lastNames: looksRut ? '' : words.slice(1).join(' '), rut: looksRut ? q.trim() : '', birthDate: '', phone: '' });
  };
  const reset = () => { setQ(''); setPicked(null); setCreating(null); setF(emptyDebtForm()); setError(''); };
  const who = !!picked || (!!creating && !!creating.firstNames.trim() && !!creating.lastNames.trim() && !!creating.rut.trim() && !!creating.birthDate);
  const canSave = who && Number(f.amount) > 0 && f.concepts.length > 0 && !busy;

  const save = async (again: boolean) => {
    if (!canSave) return;
    setBusy(true);
    try {
      await api.debts.create({
        year, ...debtBody(f),
        playerId: picked?.id ?? null,
        newPlayer: creating ? { ...creating, firstNames: creating.firstNames.trim(), lastNames: creating.lastNames.trim(), phone: creating.phone.trim() || null } : null,
      });
      toast(`Deuda de ${clp(Number(f.amount))} registrada`);
      if (again) { reset(); window.scrollTo?.({ top: 0 }); } else nav('/finanzas/deudas');
    } catch (e) {
      setError(e instanceof ApiFailure
        ? e.code === 'apoderado_requerido' ? 'Es menor de edad: créalo desde Plantel › Nuevo jugador, con su apoderado, y vuelve aquí.' : failureText(e)
        : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="nueva-deuda">
      <div className="page-head"><h1>Registrar deuda {year}</h1></div>
      <form className="panel debt-form" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        {error && <p className="error" role="alert">{error}</p>}
        {picked ? (
          <div className="debt-who">
            <span className="avatar placeholder" aria-hidden="true">{picked.fullName[0]}</span>
            <span><b>{picked.fullName}</b><small className="muted">{formatRut(picked.rut)}{picked.categories[0] ? ` · ${picked.categories[0].name}` : ''}</small></span>
            <button type="button" className="link" onClick={() => setPicked(null)}>Cambiar</button>
          </div>
        ) : creating ? (
          <fieldset className="debt-newp">
            <legend>Persona nueva <button type="button" className="link" onClick={() => setCreating(null)}>Buscar otra vez</button></legend>
            <div className="row2">
              <label>Nombres<input value={creating.firstNames} onChange={(e) => setCreating({ ...creating, firstNames: e.target.value })} required /></label>
              <label>Apellidos<input value={creating.lastNames} onChange={(e) => setCreating({ ...creating, lastNames: e.target.value })} required /></label>
            </div>
            <div className="row2">
              <label>RUT<input value={creating.rut} onChange={(e) => setCreating({ ...creating, rut: e.target.value })} placeholder="12.345.678-9" required /></label>
              <label>Fecha de nacimiento<input type="date" value={creating.birthDate} onChange={(e) => setCreating({ ...creating, birthDate: e.target.value })} required /></label>
            </div>
            <label>Teléfono (opcional, para recordarle por WhatsApp)<input inputMode="tel" value={creating.phone} onChange={(e) => setCreating({ ...creating, phone: e.target.value })} placeholder="+56 9 1234 5678" /></label>
            <p className="muted small">Se crea su ficha con estos datos; el resto se completa después en Plantel.</p>
          </fieldset>
        ) : (
          <div className="debt-search">
            <label>Persona<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o RUT" autoFocus /></label>
            {debounced.length >= 2 && (
              <ul className="plain debt-results" aria-label="Resultados">
                {(found.data?.items ?? []).slice(0, 6).map((p) => (
                  <li key={p.id}><button type="button" onClick={() => setPicked(p)}><b>{p.fullName}</b> <small className="muted">· {formatRut(p.rut)}{p.categories[0] ? ` · ${p.categories[0].name}` : ''}</small></button></li>
                ))}
                <li><button type="button" className="add" onClick={startCreate}>+ Crear “{q.trim()}” <small className="muted">(no está en la app)</small></button></li>
              </ul>
            )}
          </div>
        )}
        <DebtFields f={f} set={setF} />
        <div className="actions">
          <button type="button" className="btn" disabled={!canSave} onClick={() => save(true)}>Guardar y otra</button>
          <button className="btn primary" disabled={!canSave}><Ocupado si={busy} texto="Guardando…">Guardar</Ocupado></button>
        </div>
      </form>
    </section>
  );
}

/** Configuración › Cuotas y caja: lo que ve el jugador en "Cómo pagar". */
export function ComoPagarPanel() {
  const res = useAsync(() => api.debts.howToPay(), []);
  const [text, setText] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  if (!res.data) return res.loading ? <EsqueletoPanel lineas={2} /> : null;
  const cur = text ?? res.data.text ?? '';
  return (
    <form className="panel caja-form" onSubmit={async (e) => {
      e.preventDefault();
      try { await api.debts.saveHowToPay(cur.trim() || null); setMsg('Datos guardados'); setText(null); res.reload(); } catch (err) { setMsg(err instanceof ApiFailure ? failureText(err) : 'Error'); }
    }}>
      <h2>Datos para transferir</h2>
      <p className="muted small">El jugador los ve en su perfil, bajo “Cómo pagar”, cuando debe algo.</p>
      <label>Datos de la cuenta<textarea rows={3} maxLength={500} value={cur} onChange={(e) => setText(e.target.value)} placeholder="Banco, tipo y número de cuenta, RUT, correo para el comprobante" /></label>
      {msg && <p className="muted small" role="status">{msg}</p>}
      <div className="actions"><button className="btn primary">Guardar datos</button></div>
    </form>
  );
}
