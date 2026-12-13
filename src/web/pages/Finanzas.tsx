import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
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

/** Finanzas > Jugadores: condición de cuotas de cada jugador, con acceso a sus pagos. */
export function FinanzasJugadores() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [params] = useSearchParams();
  const [onlyDebtors, setOnlyDebtors] = useState(() => params.get('deudores') === '1');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const cats = useAsync(() => api.categories.list(), []);
  const activeCats = (cats.data?.items ?? []).filter((c) => c.active);
  const [categoryId, setCategoryId] = useCategory(activeCats, true);
  const list = useAsync(() => api.players.list({ q: debounced, status: 'todos', categoryId: categoryId || undefined, fee: onlyDebtors ? 'atrasado' : undefined }), [debounced, onlyDebtors, categoryId]);
  // Los dados de baja solo aparecen si quedaron debiendo: esa deuda no se puede perder de vista.
  const items = (list.data?.items ?? []).filter((p) => p.status !== 'baja' || p.fee.status === 'atrasado');

  return (
    <section>
      <CategoryTabs cats={activeCats} value={categoryId} onChange={setCategoryId} allowAll />
      <div className="search-row">
        <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="panel">
        <label className="check"><input type="checkbox" checked={onlyDebtors} onChange={(e) => setOnlyDebtors(e.target.checked)} /> Con deuda</label>
        {list.data && items.length === 0 ? (
          <p className="muted">{onlyDebtors ? 'Nadie tiene cuotas atrasadas.' : 'No hay jugadores.'}</p>
        ) : (
          <ul className="plain fee-rows" aria-label="Jugadores">
            {items.map((p) => {
              const principal = p.categories.find((c) => c.role === 'principal') ?? p.categories[0];
              return (
                <li key={p.id}>
                  <Link to={`/finanzas/jugadores/${p.id}`}>
                    <strong title={p.fullName}>{p.shortName}</strong>
                    <span className="muted small">{principal?.name ?? 'Sin categoría'}{p.status === 'baja' ? ' · Dado de baja' : ''}</span>
                  </Link>
                  {p.fee.status === 'atrasado' ? <span className="chip danger">Debe {clp(p.fee.amountDue ?? 0)}</span>
                    : p.fee.status === 'al_dia' ? <span className="chip fee-al_dia">Al día</span>
                    : <span className="chip">Sin información</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Finanzas > pagos de un jugador: cabecera común con datos de dinero, meses, registrar pago, sin cobro, monto diferenciado. */
export function FinanzasJugador() {
  const { id = '' } = useParams();
  const detail = useAsync(() => Promise.all([api.players.get(id), api.positions.list()]), [id]);
  const fees = useAsync(() => api.fees.playerFees(id), [id]);
  const [paying, setPaying] = useState(false);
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
  if (!detail.data) return <p className="muted">Cargando…</p>;
  const [d, { items: positions }] = detail.data;
  const p = d.player;
  const f = fees.data;
  const current = f?.seasons[f.seasons.length - 1];
  const months = current?.months ?? [];
  const paidCount = months.filter((m) => m.state === 'pagado').length;
  const monthly = current?.override?.monthlyAmount ?? current?.monthlyAmount ?? null;
  const lastPayment = f?.payments.reduce<string | null>((a, x) => (!a || x.paidOn > a ? x.paidOn : a), null) ?? null;
  const debt = f?.status.amountDue ?? 0;
  const canPay = !!f?.seasons.some((s) => (s.months ?? []).some((m) => m.state === 'vencido' || m.state === 'pendiente'));
  const reminder = f && p.phone ? overdueReminder(p.firstNames, CLUB.name, f.seasons) : null;
  const openPayment = () => {
    setPaying(true);
    setTimeout(() => document.querySelector('.pay-sheet, .fees-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  };

  return (
    <article className="ficha">
      <PlayerHeader
        detail={d}
        positions={positions}
        tools={<Link className="btn icon" to={`/jugadores/${p.id}`} aria-label="Ver ficha" title="Ver ficha"><IdCardIcon /></Link>}
        facts={f && <>
          {f.status.status === 'atrasado' ? <span className="chip danger">Debe {clp(debt)}</span>
            : f.status.status === 'al_dia' ? <span className="chip fee-al_dia">Al día</span>
            : <span className="chip">Sin información</span>}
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
      <FeesPanel playerId={id} today={todayInChile()} res={fees} paying={paying} setPaying={setPaying} onChanged={detail.reload} />
    </article>
  );
}

/** Finanzas > Configuración: calendario y montos de la temporada vigente. */
export function FinanzasConfiguracion() {
  const seasons = useAsync(() => api.seasons.list(), []);
  if (!seasons.data) return <p className="muted">Cargando…</p>;
  const current = seasons.data.items.find((s) => s.isCurrent);
  if (!current) return <p className="muted">No hay una temporada actual. Márcala en Plantel › Categorías.</p>;
  return (
    <>
      <OpeningPanel />
      <FeeConfigPanel seasonId={current.id} seasonName={current.name} />
      <ExpenseCategoriesPanel />
    </>
  );
}
