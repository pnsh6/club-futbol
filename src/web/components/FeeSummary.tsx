import type { FeeStatus } from '../../shared/types';
import { api } from '../api';
import { FEE_LABEL, clp } from '../labels';
import { useAsync } from '../useAsync';

/** Resumen de cuotas para la ficha (Administración): condición, cuánto pagó en la temporada y cuánto debe. Sin acciones. */
export default function FeeSummary({ playerId, fee }: { playerId: string; fee: FeeStatus }) {
  const res = useAsync(() => api.fees.playerFees(playerId), [playerId]);
  const f = res.data;
  const current = f?.seasons[f.seasons.length - 1];
  const paid = current ? f!.payments.filter((p) => p.seasonId === current.seasonId).reduce((a, p) => a + p.amount, 0) : 0;
  return (
    <section className="panel fee-summary-card">
      <h2>Cuotas</h2>
      <p><span className={`chip fee-${fee.status}`}>{FEE_LABEL[fee.status][0].toUpperCase() + FEE_LABEL[fee.status].slice(1)}</span></p>
      {current && fee.status !== 'sin_informacion' && (
        <dl className="facts">
          <div className="row"><dt>Pagado {current.seasonName}</dt><dd>{clp(paid)}</dd></div>
          <div className="row"><dt>Debe</dt><dd className={fee.amountDue ? 'fee-atrasado' : undefined}>{clp(fee.amountDue ?? 0)}</dd></div>
        </dl>
      )}
    </section>
  );
}
