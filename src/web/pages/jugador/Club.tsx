import { todayInChile } from '../../../shared/dates';
import type { MatchListItem } from '../../../shared/types';
import { api } from '../../api';
import { useMe } from '../../auth';
import { useAsync } from '../../useAsync';
import { Liga } from '../Entrenador';
import { CLUB } from '../../club';
import { Hero, RESULT_CLASS, RESULT_LABEL, Rendimiento, scoreOf } from '../Partidos';

const ddmm = (date: string) => { const [, m, d] = date.split('-'); return `${d}/${m}`; };

/** Inicio del jugador: próximo partido, liga, rendimiento y últimos resultados de su categoría principal. */
export default function Club() {
  const me = useMe();
  const categoryId = me.categoryIds?.[0] ?? '';
  const list = useAsync(() => (categoryId ? api.matches.list(categoryId) : Promise.resolve({ items: [] as MatchListItem[] })), [categoryId]);
  const league = useAsync(() => (categoryId ? api.league(categoryId).catch(() => null) : Promise.resolve(null)), [categoryId]);
  if (!categoryId) return <div className="panel"><p className="muted">Todavía no estás inscrito en una categoría esta temporada. Habla con el secretario.</p></div>;
  const items = list.data?.items ?? [];
  const next = items.find((m) => !m.played);
  const played = items.filter((m) => m.played).slice(0, 5);
  const crests = league.data && league.data.configured ? league.data.crests : {};
  return (
    <section className="partidos club-jugador">
      {list.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {next && <Hero m={next} today={todayInChile()} rivalCrest={crests[next.rival] ?? null} actions={false} />}
      <Liga categoryId={categoryId} />
      <Rendimiento categoryId={categoryId} />
      {played.length > 0 && (
        <>
          <h2 className="sec">Últimos resultados</h2>
          <ul className="panel plain results">
            {played.map((m) => {
              const s = scoreOf(m);
              return (
                <li key={m.id}><span className="muted">{ddmm(m.date)}</span><span>{CLUB.short} {s?.text ?? '–'} {m.rival}</span>
                  {s && <span className={`chip ${RESULT_CLASS[s.result]}`}>{RESULT_LABEL[s.result]}</span>}</li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
