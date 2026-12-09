import { useEffect, useState } from 'react';
import { todayInChile } from '../../shared/dates';
import { crestFor } from '../../shared/league';
import { GROUP_ICON, GROUP_LABEL, coachBoard, effectiveMark, groupIsShort, type CoachRow } from '../../shared/matches';
import type { MatchListItem } from '../../shared/types';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { CAT_KEY, Hero } from './Partidos';

/** Aviso corto al lado del nombre (nunca cuotas: el DT no debe verlas). */
function hint(r: CoachRow): string | null {
  if (r.injured) return 'lesionado';
  if (r.suspended) return 'suspendido';
  if (r.status === 'trabajo') return 'trabaja';
  if (r.status === 'no_va') return 'no va';
  return null;
}

function Line({ r }: { r: CoachRow }) {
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

/** Deportivo › Entrenador: quiénes están para el próximo partido, por posición. */
export default function Entrenador() {
  const cats = useAsync(() => api.categories.list(), []);
  const active = (cats.data?.items ?? []).filter((c) => c.active);
  const [chosen, setChosen] = useState(() => localStorage.getItem(CAT_KEY) ?? '');
  const categoryId = active.some((c) => c.id === chosen) ? chosen : (active[0]?.id ?? '');
  useEffect(() => { if (categoryId) localStorage.setItem(CAT_KEY, categoryId); }, [categoryId]);
  const list = useAsync(() => (categoryId ? api.matches.list(categoryId) : Promise.resolve({ items: [] as MatchListItem[] })), [categoryId]);
  const next = (list.data?.items ?? []).find((m) => !m.played) ?? null;
  const detail = useAsync(() => (next ? api.matches.get(next.id) : Promise.resolve(null)), [next?.id]);
  const league = useAsync(() => (categoryId ? api.league(categoryId).catch(() => null) : Promise.resolve(null)), [categoryId]);
  const crests = league.data && league.data.configured ? league.data.crests : {};
  const board = detail.data ? coachBoard(detail.data.rows) : null;

  return (
    <section className="partidos coach">
      <div className="cattabs" role="tablist" aria-label="Categoría">
        {active.map((c) => <button key={c.id} type="button" role="tab" aria-selected={c.id === categoryId} className={c.id === categoryId ? 'on' : ''} onClick={() => setChosen(c.id)}
          ref={c.id === categoryId ? (el) => { el?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); } : undefined}>{c.name}</button>)}
      </div>
      {list.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {list.data && !next && <div className="panel empty"><p>No hay próximo partido.</p></div>}
      {next && <Hero m={next} today={todayInChile()} rivalCrest={crestFor(crests, next.rival)} actions={false} />}
      {detail.error && <p className="error" role="alert">No se pudo cargar la convocatoria.</p>}
      {board && (
        <>
          <h2 className="sec">Para el partido</h2>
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
              <h2 className="sec">Lesionados y suspendidos · {board.out.length}</h2>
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
