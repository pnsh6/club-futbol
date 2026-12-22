import { useParams } from 'react-router';
import { crestFor } from '../../../shared/league';
import { api } from '../../api';
import { useMe } from '../../auth';
import { CLUB } from '../../club';
import { EsqueletoPagina } from '../../components/Esqueleto';
import { dayDate } from '../../labels';
import { useAsync } from '../../useAsync';
import { Crest, RESULT_LABEL, scoreOf } from '../Partidos';

/** Un partido jugado, como lo ve el jugador: resultado, lo que hizo él y quién hizo los goles. */
export default function ResumenPartido() {
  const { id = '' } = useParams();
  const me = useMe();
  const res = useAsync(() => api.matches.summary(id), [id]);
  const categoryId = res.data?.match.categoryId;
  const league = useAsync(() => (categoryId ? api.league(categoryId).catch(() => null) : Promise.resolve(null)), [categoryId]);
  if (res.error) return <p className="error" role="alert">No se pudo cargar el partido.</p>;
  if (!res.data) return <EsqueletoPagina />;
  const { match: m, scorers, mine } = res.data;
  const s = scoreOf(m);
  const crest = league.data?.configured ? crestFor(league.data.crests, m.rival) : null;
  const cards = [mine && mine.yellow > 0 && `${mine.yellow} ${mine.yellow === 1 ? 'amarilla' : 'amarillas'}`, mine?.red && 'Roja'].filter(Boolean).join(' · ');
  return (
    <section className="partidos club-jugador">
      <div className="hero">
        <div className="cc-head"><span>{m.categoryName}</span><span>{s ? RESULT_LABEL[s.result] : 'Sin resultado'}</span></div>
        <div className="teams">
          <div><Crest url={CLUB.logo} name={CLUB.name} /><strong>{CLUB.short}</strong></div>
          <div className="when score">{s?.text ?? '–'}<small>{dayDate(m.date)}</small></div>
          <div><Crest url={crest} name={m.rival} /><strong>{m.rival}</strong></div>
        </div>
      </div>
      <h2 className="sec">Tu partido</h2>
      <div className="panel tight">
        <ul className="plain lead">
          <li><span className="nm">Jugaste</span><span className="v">{mine?.attended ? 'Sí' : 'No'}</span></li>
          {mine?.attended && <li><span className="nm">Goles</span><span className="v">{mine.goals}</span></li>}
          {mine?.attended && <li><span className="nm">Tarjetas</span><span className="v">{cards || 'Ninguna'}</span></li>}
        </ul>
      </div>
      {(m.goalsFor ?? 0) > 0 && (
        <>
          <h2 className="sec">Goles</h2>
          <div className="panel tight">
            {scorers.length === 0 ? <p className="muted pad">El club aún no anota quién hizo los goles.</p> : (
              <ul className="plain lead">
                {scorers.map((p) => <li key={p.playerId} className={p.playerId === me.playerId ? 'me' : undefined}><span className="nm">{p.name}{p.playerId === me.playerId && ' (tú)'}</span><span className="v">{p.goals}</span></li>)}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
