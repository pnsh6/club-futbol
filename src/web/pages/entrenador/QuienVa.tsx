import { Link, useParams } from 'react-router';
import { GROUP_ICON, GROUP_LABEL, coachBoard, effectiveMark, groupIsShort, type CoachRow } from '../../../shared/matches';
import { api } from '../../api';
import { dayDate } from '../../labels';
import { useMe } from '../../auth';
import { useAsync } from '../../useAsync';
import { EsqueletoLista } from '../../components/Esqueleto';

/** Aviso corto al lado del nombre (nunca cuotas: el DT no debe verlas). */
function hint(r: CoachRow): string | null {
  if (r.injured) return 'lesionado';
  if (r.suspended) return 'suspendido';
  if (r.blocked) return 'no habilitado (secretaría)';
  if (r.status === 'trabajo') return 'trabaja';
  if (r.status === 'no_va') return 'no va';
  return null;
}

export function Line({ r }: { r: CoachRow }) {
  const h = hint(r);
  return (
    <li>
      <span className="nm">{r.name}{r.kind === 'apoyo' && <em> · apoyo {r.categoryName.toLowerCase()}</em>}</span>
      {r.yellowsAfter === 2 && !r.injured && !r.suspended && <span title="2 amarillas: con la 3ª se pierde 1 fecha" aria-label="2 amarillas">🟨🟨</span>}
      {h && <em>{h}</em>}
      <span className="mk" aria-hidden="true">{effectiveMark(r)}</span>
    </li>
  );
}

/** Quién va a un partido, por posición; aparte lesionados y suspendidos. */
export default function QuienVa() {
  const me = useMe();
  const { id = '' } = useParams();
  const detail = useAsync(() => api.matches.get(id), [id]);
  const d = detail.data;
  const board = d ? coachBoard(d.rows) : null;
  return (
    <section className="partidos coach">
      
      {detail.error && <p className="error" role="alert">No se pudo cargar la convocatoria.</p>}
      {!d && !detail.error && <EsqueletoLista texto="Cargando convocatoria…" />}
      {d && board && (
        <>
          <div className="qv-head">
            <div><h1>vs {d.match.rival}</h1><span className="muted">{dayDate(d.match.date)}{d.match.field ? ` · Cancha ${d.match.field}` : ''}</span></div>
            {!d.match.played && me.role !== 'pf' && <Link className="btn" to={`/deportivo/entrenador/partidos/${id}/planificar`}>Planificar partido</Link>}
          </div>
          {board.groups.length === 0 ? <div className="panel"><p className="muted">No hay jugadores disponibles.</p></div> : (
            <div className="panel coach-list">
              {board.groups.map((g) => (
                <div key={g.group} className="cg">
                  <h3 className={groupIsShort(g) ? 'short' : ''}><span>{GROUP_ICON[g.group]} {GROUP_LABEL[g.group]}</span><b>{g.going} de {g.rows.length}</b></h3>
                  <ul className="plain">{g.rows.map((r) => <Line key={r.playerId} r={r} />)}</ul>
                </div>
              ))}
            </div>
          )}
          {board.out.length > 0 && (
            <>
              <h2 className="sec">{board.out.some((r) => r.blocked && !r.injured && !r.suspended) ? 'No pueden jugar' : 'Lesionados y suspendidos'} · {board.out.length}</h2>
              <div className="panel coach-list">
                <ul className="plain">{board.out.map((r) => <Line key={r.playerId} r={r} />)}</ul>
              </div>
            </>
          )}
          {board.groups.some((g) => g.rows.some((r) => r.yellowsAfter === 2 && !r.injured && !r.suspended)) && <p className="muted small">🟨🟨 = 2 amarillas (con la 3ª se pierde 1 fecha)</p>}
        </>
      )}
    </section>
  );
}
