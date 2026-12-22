import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { api } from '../api';
import FeeConfigPanel from '../components/FeeConfigPanel';
import { FeesPanel } from '../components/FeesCard';
import { ExpenseCategoriesPanel, OpeningPanel } from './Caja';
import { IdCardIcon, MoneyIcon, BellIcon, WhatsAppIcon } from '../components/Icons';
import PlayerHeader from '../components/PlayerHeader';
import { CLUB } from '../club';
import { overdueReminder, whatsappUrl } from '../../shared/reminder';
import { clp, dayDate } from '../labels';
import { useAsync } from '../useAsync';
import { CategoryTabs, useCategory } from '../components/CategoryTabs';
import { DebtPanel } from '../components/DebtPanel';
import { ComoPagarPanel, DeudasRecuadro } from './Deudas';
import { EsqueletoFicha, EsqueletoLista, EsqueletoPagina } from '../components/Esqueleto';

type Orden = 'deuda' | 'az' | 'con_deuda';
const ORDEN: [Orden, string][] = [['deuda', 'Más deuda primero'], ['az', 'A–Z'], ['con_deuda', 'Con deuda']];

/** Finanzas > Jugadores: condición de cuotas de cada jugador (mismas tarjetas que el Plantel), con acceso a sus pagos. */
export function FinanzasJugadores() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [params] = useSearchParams();
  const path = useLocation().pathname;
  const [orden, setOrden] = useState<Orden>(() => (params.get('deudores') === '1' ? 'con_deuda' : 'deuda'));
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const cats = useAsync(() => api.categories.list(), []);
  const activeCats = (cats.data?.items ?? []).filter((c) => c.active);
  const [categoryId, setCategoryId] = useCategory(activeCats, true);
  const onlyDebtors = orden === 'con_deuda';
  const list = useAsync(() => api.players.list({ q: debounced, status: 'todos', categoryId: categoryId || undefined, fee: onlyDebtors ? 'atrasado' : undefined }), [debounced, onlyDebtors, categoryId]);
  // Los dados de baja solo aparecen si quedaron debiendo: esa deuda no se puede perder de vista.
  const items = (list.data?.items ?? []).filter((p) => p.status !== 'baja' || p.fee.status === 'atrasado' || !!p.fee.oldDebt);
  const due = (p: (typeof items)[number]) => (p.fee.status === 'atrasado' ? p.fee.amountDue ?? 0 : 0) + (p.fee.oldDebt?.balance ?? 0);
  const sorted = orden === 'az' ? [...items].sort((a, b) => a.shortName.localeCompare(b.shortName, 'es'))
    : [...items].sort((a, b) => due(b) - due(a) || a.shortName.localeCompare(b.shortName, 'es'));

  return (
    <section>
      <DeudasRecuadro />
      <CategoryTabs cats={activeCats} value={categoryId} onChange={setCategoryId} allowAll />
      <div className="search-row">
        <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="sort-chips" role="radiogroup" aria-label="Orden">
        {ORDEN.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={orden === k} className={orden === k ? 'on' : undefined} onClick={() => setOrden(k)}>{label}</button>
        ))}
      </div>
      {list.error && <p className="error">No se pudo cargar la lista.</p>}
      {!list.data && !list.error && <EsqueletoLista texto="Cargando jugadores…" />}
      {list.data && sorted.length === 0 ? (
        <div className="panel"><p className="muted">{onlyDebtors ? 'Nadie tiene cuotas atrasadas.' : 'No hay jugadores.'}</p></div>
      ) : (
        <ul className="cards" aria-label="Jugadores">
          {sorted.map((p) => {
            const principal = p.categories.find((c) => c.role === 'principal') ?? p.categories[0];
            const to = `/finanzas/jugadores/${p.id}`;
            return (
              <li key={p.id}>
                <Link to={to} className={`card${path === to ? ' current' : ''}`} aria-current={path === to ? 'page' : undefined}>
                  {p.photoUrl ? <img className="avatar" src={p.photoUrl} alt="" /> : <span className="avatar placeholder" aria-hidden="true">{p.fullName[0]}</span>}
                  <span className="card-body">
                    <strong title={p.fullName}>{p.shortName}</strong>
                    <span className="muted small">{principal?.name ?? 'Sin categoría'}{p.status === 'baja' ? ' · Dado de baja' : ''}</span>
                  </span>
                  <span className="card-flags">
                    {p.fee.oldDebt && <span className="chip old-debt">Debe {p.fee.oldDebt.year} {clp(p.fee.oldDebt.balance)}</span>}
                    {p.fee.status === 'atrasado' ? <span className="chip danger">{p.fee.oldDebt ? 'Cuotas: debe' : 'Debe'} {clp(p.fee.amountDue ?? 0)}</span>
                      : p.fee.status === 'al_dia' ? <span className="chip fee-al_dia">{p.fee.oldDebt ? 'Cuotas al día' : 'Al día'}</span>
                      : <span className="chip">{p.fee.oldDebt ? 'Sin inscribir' : 'Sin información'}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Finanzas > pagos de un jugador: cabecera común con datos de dinero, meses, registrar pago, sin cobro, monto diferenciado. */
export function FinanzasJugador() {
  const { id = '' } = useParams();
  const detail = useAsync(() => Promise.all([api.players.get(id), api.positions.list()]), [id]);
  const fees = useAsync(() => api.fees.playerFees(id), [id]);
  const [paying, setPaying] = useState(false);
  const [debtPaying, setDebtPaying] = useState(false);
  const [params, setParams] = useSearchParams();
  // ?pagar=1 (desde la ficha o "Registrar pago" del inicio): abre la hoja de pago al cargar.
  useEffect(() => {
    if (params.get('pagar') !== '1' || !fees.data) return;
    setParams({}, { replace: true });
    if (fees.data.seasons.some((s) => (s.months ?? []).some((m) => m.state === 'vencido' || m.state === 'pendiente'))) {
      setPaying(true);
      setTimeout(() => document.querySelector('.pay-sheet')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 50);
    }
  }, [fees.data]);
  if (detail.error) return <p className="error">No se encontró el jugador.</p>;
  if (!detail.data) return <EsqueletoFicha />;
  const [d, { items: positions }] = detail.data;
  const p = d.player;
  const f = fees.data;
  const current = f?.seasons[f.seasons.length - 1];
  const months = current?.months ?? [];
  const paidCount = months.filter((m) => m.state === 'pagado').length;
  const monthly = current?.override?.monthlyAmount ?? current?.monthlyAmount ?? null;
  const lastPayment = f?.payments.reduce<string | null>((a, x) => (!a || x.paidOn > a ? x.paidOn : a), null) ?? null;
  const debt = f?.status.amountDue ?? 0;
  const canPayFees = !!f?.seasons.some((s) => (s.months ?? []).some((m) => m.state === 'vencido' || m.state === 'pendiente'));
  const openDebt = (f?.debts ?? []).find((x) => x.balance > 0) ?? null;
  const canPay = canPayFees || !!openDebt;
  const reminder = f && p.phone ? overdueReminder({
    firstName: p.firstNames, club: CLUB.name, today: todayInChile(), seasons: f.seasons, debts: f.debts, howToPay: f.howToPay, hasAccess: f.hasAccess, appUrl: window.location.origin,
  }) : null;
  const openFeesPayment = () => {
    setPaying(true);
    setTimeout(() => document.querySelector('.fees-card .pay-sheet, .fees-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  };
  // Con deuda anterior, el pago parte por ahí (la más antigua) y ahí se puede elegir abonar a las cuotas.
  const openPayment = () => {
    if (!openDebt) return openFeesPayment();
    setDebtPaying(true);
    setTimeout(() => document.querySelector('.debt-pay, .debt-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  };
  const reloadAll = () => { fees.reload(); detail.reload(); };

  return (
    <article className="ficha">
      <PlayerHeader
        detail={d}
        positions={positions}
        tools={<Link className="btn icon" to={`/jugadores/${p.id}`} aria-label="Ver ficha" title="Ver ficha"><IdCardIcon /></Link>}
        facts={f && <>
          {f.status.oldDebt && <span className="chip old-debt">Debe {f.status.oldDebt.year} {clp(f.status.oldDebt.balance)}</span>}
          {f.status.status === 'atrasado' ? <span className="chip danger">{f.status.oldDebt ? `Cuotas ${current?.seasonName ?? ''} debe` : 'Debe'} {clp(debt)}</span>
            : f.status.status === 'al_dia' ? <span className="chip fee-al_dia">{f.status.oldDebt ? `Cuotas ${current?.seasonName ?? ''} al día` : 'Al día'}</span>
            : <span className="chip">{f.status.oldDebt ? 'Sin inscribir' : 'Sin información'}</span>}
          {monthly !== null && <span className="chip">{current?.override ? 'Cuota diferenciada' : 'Cuota'} {clp(monthly)}/mes</span>}
          {lastPayment && <span className="chip">Último pago {dayDate(lastPayment)}</span>}
          {months.length > 0 && <span className="chip">{paidCount} de {months.length} pagadas</span>}
        </>}
        actionsLabel="Cobrar"
        actions={(canPay || p.phone) ? <>
          {canPay && <button data-w type="button" className="action primary" onClick={openPayment}><MoneyIcon /><span>Pago</span></button>}
          {reminder && p.phone && <a className="action" href={whatsappUrl(p.phone, reminder)} target="_blank" rel="noopener noreferrer" aria-label="Recordar pago por WhatsApp"><BellIcon /><span>Recordar</span></a>}
          {p.phone && <a className="action" href={whatsappUrl(p.phone)} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /><span>WhatsApp</span></a>}
        </> : undefined}
      />
      {(f?.debts ?? []).map((x) => (
        <DebtPanel key={x.id} debt={x} today={todayInChile()} paying={debtPaying && x.id === openDebt?.id} setPaying={setDebtPaying}
          feesLabel={canPayFees && current ? `Cuotas ${current.seasonName}` : null} onPayFees={openFeesPayment} onChanged={reloadAll} />
      ))}
      <FeesPanel playerId={id} today={todayInChile()} res={fees} paying={paying} setPaying={setPaying} onChanged={detail.reload} />
    </article>
  );
}

/** Finanzas > Configuración: calendario y montos de la temporada vigente. */
export function FinanzasConfiguracion() {
  const seasons = useAsync(() => api.seasons.list(), []);
  if (!seasons.data) return <EsqueletoPagina />;
  const current = seasons.data.items.find((s) => s.isCurrent);
  if (!current) return <p className="muted">No hay una temporada actual. Márcala en Configuración › Categorías y temporadas.</p>;
  return (
    <>
      <OpeningPanel />
      <ComoPagarPanel />
      <FeeConfigPanel seasonId={current.id} seasonName={current.name} />
      <ExpenseCategoriesPanel />
    </>
  );
}
