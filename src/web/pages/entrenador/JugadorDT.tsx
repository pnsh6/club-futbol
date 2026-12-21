import { Link, useParams } from 'react-router';
import { STATUS_MARK } from '../../../shared/matches';
import { shortName } from '../../../shared/names';
import { api } from '../../api';
import { dayDate } from '../../labels';
import { useAsync } from '../../useAsync';
import { EsqueletoFicha } from '../../components/Esqueleto';

const ddmm = (date: string) => dayDate(date);
const CALL_LABEL = { va: 'va', no_va: 'no va', por_confirmar: 'por confirmar', trabajo: 'trabaja' } as const;
const EVENT_ICON = { roja: '🟥', amarillas: '🟨', liga: '⚖️', lesion: '♿' } as const;

/** Detalle futbolístico del jugador para el DT: sin cuotas, RUT ni contacto. */
export default function JugadorDT() {
  const { id = '' } = useParams();
  const q = useAsync(() => api.coach.player(id), [id]);
  if (q.error) return <section><p className="error" role="alert">No se pudo cargar el jugador.</p></section>;
  const d = q.data;
  if (!d) return <EsqueletoFicha />;
  const p = d.player, c = d.condition, s = d.season;
  const sub = [p.categoryName && `${p.categoryName}${p.shirtNumber !== null ? ` #${p.shirtNumber}` : ''}`, p.positionName ?? p.position, p.age !== null && `${p.age} años`].filter(Boolean).join(' · ');
  const cond = c.injured ? { cls: 'bad', text: `♿ Lesionado${p.statusNote ? ` · ${p.statusNote}` : ''}` }
    : c.suspended ? { cls: 'bad', text: '🟥 Suspendido' }
    : c.blocked ? { cls: 'bad', text: '🚫 No habilitado (secretaría)' }
      : c.yellows === 2 ? { cls: 'warn', text: '🟨🟨 2 amarillas · con la 3ª se pierde 1 fecha' }
        : { cls: 'ok', text: '✅ Disponible' };
  return (
    <section className="partidos coach jdt">
      
      <header className="panel ficha-head">
        {p.photoUrl ? <img className="photo" src={p.photoUrl} alt={`Foto de ${p.firstNames}`} /> : <span className="photo placeholder" aria-hidden="true">{p.firstNames?.[0]}</span>}
        <div className="ficha-id">
          <h1 className="one-line" title={`${p.firstNames} ${p.lastNames}`}>{shortName(p.firstNames, p.lastNames)}{p.nickname ? <small> “{p.nickname}”</small> : null}</h1>
          <p className="ficha-sub">{sub}</p>
          {p.secondary.length > 0 && <p className="muted small">También juega de {p.secondary.join(', ')}</p>}
        </div>
      </header>
      <div className={`cond-box ${cond.cls}`}>{cond.text}</div>
      {d.next && (
        <Link className="panel next-line" to={`/deportivo/entrenador/partidos/${d.next.matchId}`}>
          <span>Próximo: vs {d.next.rival} · {ddmm(d.next.date)}</span><b>{STATUS_MARK[d.next.status]} {CALL_LABEL[d.next.status]}</b>
        </Link>
      )}
      <h2 className="sec">Temporada{s.name ? ` ${s.name}` : ''}</h2>
      <div className="panel">
        <div className="kpis">
          <div><b>{s.played}<small>/{s.total}</small></b><span>Partidos</span></div><div><b>{s.goals}</b><span>Goles</span></div>
          <div><b>{s.yellow}</b><span>Amarillas</span></div><div><b>{s.red}</b><span>Rojas</span></div>
        </div>
        {s.league && <span className="muted small">Según la liga: {s.league.goals} goles · {s.league.yellows} amarillas</span>}
      </div>
      {d.events.length > 0 && (
        <>
          <h2 className="sec">Lesiones y sanciones</h2>
          <div className="panel"><ul className="plain events">{d.events.map((e, i) => <li key={i}><span aria-hidden="true">{EVENT_ICON[e.kind]}</span><span className="grow">{e.text}</span><span className="muted small">{ddmm(e.date)}</span></li>)}</ul></div>
        </>
      )}
      <h2 className="sec">Partidos</h2>
      <div className="panel rows">
        {d.matches.length === 0 ? <p className="muted">Todavía no hay partidos jugados.</p> : d.matches.map((m) => (
          <Link key={m.matchId} className="row2" to={`/deportivo/partidos/${m.matchId}`}>
            <span className="dateb"><b>{ddmm(m.date)}</b></span>
            <span className="grow"><strong>vs {m.rival}</strong><span>{m.goalsFor !== null ? `${m.goalsFor} – ${m.goalsAgainst}` : 'sin resultado'}</span></span>
            <span className="jline">{m.attended ? <>{m.goals > 0 && `⚽${m.goals > 1 ? m.goals : ''} `}{m.yellow > 0 && `🟨${m.yellow > 1 ? m.yellow : ''} `}{m.red && '🟥 '}jugó</> : <span className="muted">no jugó</span>}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
