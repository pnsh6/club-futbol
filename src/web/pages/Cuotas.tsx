import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { seasonYear } from '../../shared/eligibility';
import { MONTH_LONG } from '../../shared/fees';
import { api } from '../api';
import { MONTH_STATE_LABEL, clp } from '../labels';
import { useAsync } from '../useAsync';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Quién pagó, quién debe y quién está sin cobro en un mes de la temporada vigente. */
export default function Cuotas({ today = todayInChile() }: { today?: string }) {
  const base = useAsync(() => Promise.all([api.seasons.list(), api.categories.list()]), []);
  const season = base.data?.[0].items.find((s) => s.isCurrent) ?? null;
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [categoryId, setCategoryId] = useState('');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  const view = useAsync(
    () => (season ? api.fees.month(season.id, month, categoryId || undefined) : Promise.resolve(null)),
    [season?.id, month, categoryId],
  );
  const data = view.data;
  const settings = data?.settings;

  // Si el mes de hoy queda fuera del calendario, mostrar el mes más cercano dentro de él.
  useEffect(() => {
    if (!settings) return;
    if (month > settings.endMonth) setMonth(settings.endMonth);
    else if (month < settings.startMonth) setMonth(settings.startMonth);
  }, [settings, month]);

  if (base.error) return <p className="error" role="alert">No se pudieron cargar las cuotas.</p>;
  if (!base.data) return <p className="muted">Cargando…</p>;
  if (!season) return <p className="muted">No hay una temporada actual. Márcala en Administración &gt; Categorías.</p>;
  const year = seasonYear(season.name) ?? '';
  const rows = (data?.rows ?? []).filter((r) => !onlyDebtors || r.state === 'vencido');

  return (
    <section className="cuotas">
      <div className="panel">
        <div className="month-nav">
          <button type="button" className="btn icon" aria-label="Mes anterior" disabled={!settings || month <= settings.startMonth} onClick={() => setMonth(month - 1)}>‹</button>
          <h1>{cap(MONTH_LONG[month])} {year}</h1>
          <button type="button" className="btn icon" aria-label="Mes siguiente" disabled={!settings || month >= settings.endMonth} onClick={() => setMonth(month + 1)}>›</button>
        </div>
        {data && (
          <div className="fee-summary">
            <div><strong className="collected">{clp(data.summary.collected)}</strong><span className="muted small">Pagado de {MONTH_LONG[month]}</span></div>
            <div><strong className="pending">{clp(data.summary.pending)}</strong><span className="muted small">Por cobrar</span></div>
            <div><strong className="waived">{data.summary.waived}</strong><span className="muted small">Sin cobro</span></div>
          </div>
        )}
        {data && (
          <p className="muted small fee-summary-note">
            Suma lo pagado de las cuotas de {MONTH_LONG[month]}, aunque se haya pagado antes{data.summary.inAdvance > 0 ? ` (incluye ${clp(data.summary.inAdvance)} pagados por adelantado)` : ''}. Lo que entró a la cuenta cada mes está en <Link to="/finanzas/caja">Caja</Link>.
          </p>
        )}
      </div>

      <div className="panel">
        <div className="fee-calendar">
          <label>Categoría
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Todas</option>
              {base.data[1].items.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={onlyDebtors} onChange={(e) => setOnlyDebtors(e.target.checked)} /> Solo deudores</label>
        </div>
        {data && rows.length === 0 ? (
          <p className="muted">{onlyDebtors ? 'Nadie debe cuota este mes.' : 'No hay jugadores con cuota en este mes.'}</p>
        ) : (
          <ul className="plain fee-rows" aria-label="Jugadores">
            {rows.map((r) => (
              <li key={r.playerId}>
                <Link to={`/finanzas/jugadores/${r.playerId}`}>
                  <strong title={r.fullName}>{r.shortName}</strong>
                  <span className="muted small">{r.categoryName} · {clp(r.amount)}</span>
                </Link>
                <span className={`chip month-${r.state}`}>{MONTH_STATE_LABEL[r.state]}{r.paid > 0 && r.state !== 'pagado' ? ` · abono ${clp(r.paid)}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
