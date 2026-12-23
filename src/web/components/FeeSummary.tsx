import { Link } from 'react-router';
import { MONTH_SHORT } from '../../shared/fees';
import { useCan } from '../auth';
import type { FeeStatus } from '../../shared/types';
import { api } from '../api';
import { FEE_LABEL, clp, formatDate } from '../labels';
import { useAsync } from '../useAsync';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Resumen de cuotas para la ficha (Plantel): condición, cuotas pagadas / con abono / atrasadas / por vencer, pagado y deuda. Con `links`, lleva a los pagos y a registrar uno. */
export default function FeeSummary({ playerId, fee, links = false, debtLine = true }: { playerId: string; fee: FeeStatus; links?: boolean; debtLine?: boolean }) {
  const canPay = useCan('POST', `/players/${playerId}/payments`);
  const res = useAsync(() => api.fees.playerFees(playerId), [playerId]);
  const f = res.data;
  const current = f?.seasons[f.seasons.length - 1];
  const months = current?.months ?? [];
  const paidCount = months.filter((m) => m.state === 'pagado').length;
  const partial = months.filter((m) => m.state !== 'pagado' && m.paid > 0);
  const late = months.filter((m) => m.state === 'vencido' && m.paid === 0).length;
  const upcoming = months.filter((m) => m.state === 'pendiente' && m.paid === 0).length;
  const unpaid = late + upcoming;
  const waived = months.filter((m) => m.state === 'sin_cobro').length;
  const paidSeason = current
    ? f!.payments.flatMap((p) => p.allocations).filter((a) => a.seasonId === current.seasonId).reduce((a, x) => a + x.amount, 0)
    : 0;
  const rest = [late && plural(late, 'atrasada', 'atrasadas'), upcoming && `${upcoming} por vencer`, waived && `${waived} sin cobro`].filter(Boolean).join(' · ');
  const label = FEE_LABEL[fee.status];

  return (
    <section className="panel fee-summary-card">
      <div className="fee-head">
        <h2>Cuotas{current ? ` ${current.seasonName}` : ''}</h2>
        {links ? <Link className="link strong" to={`/finanzas/jugadores/${playerId}`}>Ver pagos ›</Link>
          : <span className={`chip fee-${fee.status}`}>{label[0].toUpperCase() + label.slice(1)}</span>}
      </div>
      {current && current.months && (
        <>
          <ul className="plain fee-counts">
            <li><strong>{paidCount} de {months.length}</strong> cuotas pagadas</li>
            {partial.map((m) => <li key={m.month}>Con abono: {clp(m.paid)} de {clp(m.amount)} ({MONTH_SHORT[m.month]}{m.state === 'vencido' ? ', atrasada' : ''})</li>)}
            {rest && <li>{rest}</li>}
          </ul>
          <dl className="facts">
            <div className="row"><dt>Pagado {current.seasonName}</dt><dd>{clp(paidSeason)}</dd></div>
            <div className="row"><dt>Debe</dt><dd className={fee.amountDue ? 'fee-atrasado' : undefined}>{clp(fee.amountDue ?? 0)}</dd></div>
          </dl>
        </>
      )}
      {debtLine && (f?.debts ?? []).filter((d) => d.balance > 0).map((d) => (
        <dl key={d.id} className="facts debt-line">
          <div className="row"><dt>Deuda {d.year}{d.overdue ? ' · plazo vencido' : d.dueOn ? ` · plazo ${formatDate(d.dueOn)}` : ''}</dt><dd className="old-debt-amt">{clp(d.balance)}</dd></div>
        </dl>
      ))}
      {links && canPay && (unpaid > 0 || partial.length > 0) && <Link className="btn wide" to={`/finanzas/jugadores/${playerId}?pagar=1`}>$ Registrar pago</Link>}
    </section>
  );
}
