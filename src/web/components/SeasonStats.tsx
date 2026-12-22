import { cadaPartidos, type Suspension } from '../../shared/matches';
import type { PlayerSports } from '../../shared/types';

const R = 46;
const LARGO = 2 * Math.PI * R;

const suspensionText = (x: Suspension) =>
  x.kind === 'expulsado' ? 'Expulsado de la liga: no puedes jugar'
    : x.kind === 'fallo' ? 'Suspendido: la liga aún no define cuántas fechas'
      : `Suspendido: ${x.games === 1 ? 'te queda 1 fecha' : `te quedan ${x.games} fechas`}`;

/** Temporada del jugador: anillo con los partidos asistidos del total, y goles y tarjetas con su promedio. */
export default function SeasonStats({ stats: s }: { stats: PlayerSports }) {
  const goals = cadaPartidos(s.goals, s.played);
  const cards = cadaPartidos(s.yellow + s.red, s.played);
  return (
    <>
      <h2 className="sec">Mi temporada{s.seasonName ? ` ${s.seasonName}` : ''}</h2>
      <div className="panel">
        <div className="season-stats">
          <div className="season-ring" role="img" aria-label={`Asististe a ${s.played} de ${s.total} partidos`}>
            <svg viewBox="0 0 104 104" fill="none" strokeWidth="9" aria-hidden="true">
              <circle cx="52" cy="52" r={R} className="bg" />
              {s.played > 0 && s.total > 0 && <circle cx="52" cy="52" r={R} className="fg" strokeLinecap="round" strokeDasharray={`${LARGO * Math.min(1, s.played / s.total)} ${LARGO}`} />}
            </svg>
            <div><b>{s.played}</b>{s.total > 0 && <small> de {s.total}</small>}<span>partidos</span></div>
          </div>
          <ul className="plain">
            <li><span>Goles{goals && <small>{goals}</small>}</span><b>{s.goals}</b></li>
            <li>
              <span>Tarjetas{cards && <small>{cards}</small>}</span>
              <b className="cards">
                <span role="img" aria-label={`${s.yellow} amarillas`}><i className="yellow" />{s.yellow}</span>
                <span role="img" aria-label={`${s.red} rojas`}><i className="red" />{s.red}</span>
              </b>
            </li>
          </ul>
        </div>
        {s.suspension && <p className="fee-atrasado small">{suspensionText(s.suspension)}</p>}
      </div>
    </>
  );
}
