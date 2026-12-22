import { todayInChile } from '../../../shared/dates';
import type { MatchListItem } from '../../../shared/types';
import { useState } from 'react';
import { ApiFailure, api, failureText } from '../../api';
import { useToast } from '../../toast';
import { dayDate } from '../../labels';
import { useMe } from '../../auth';
import { useAsync } from '../../useAsync';
import { Liga } from '../Entrenador';
import { CLUB } from '../../club';
import { Hero, RESULT_CLASS, RESULT_LABEL, Rendimiento, scoreOf } from '../Partidos';
import { EsqueletoPartido, Hueso } from '../../components/Esqueleto';

const ddmm = (date: string) => dayDate(date);
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "¿Vas el sábado?" con Voy / No voy. Después muestra la respuesta y deja cambiarla. */
function MyAnswer({ matchId, date, onChange }: { matchId: string; date: string; onChange: () => void }) {
  const mine = useAsync(() => api.matches.mine(matchId).catch(() => null), [matchId]);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState(false);
  const [editing, setEditing] = useState(false);
  const d = mine.data;
  if (!d) return mine.loading ? <Hueso h={44} r={999} /> : null;
  if (d.blocked) return <p className="answered off">{d.blocked === 'suspendido' ? 'Estás suspendido para este partido.' : 'Estás marcado como lesionado. Avisa al secretario cuando vuelvas.'}</p>;
  const answer = async (status: 'va' | 'no_va' | 'trabajo') => {
    setBusy(true);
    try {
      await api.matches.answer(matchId, status);
      toast(status === 'va' ? '¡Anotado! Vas al partido' : 'Anotado: no vas');
      setWhy(false); setEditing(false); mine.reload(); onChange();
    } catch (e) { toast(e instanceof ApiFailure ? failureText(e) : 'No se pudo guardar. Revisa la señal.', { tone: 'bad' }); }
    setBusy(false);
  };
  const answered = d.status !== 'por_confirmar';
  if (answered && !editing) {
    return (
      <div className="answered">
        <span>{d.status === 'va' ? '✓ Confirmaste que vas' : d.status === 'trabajo' ? 'Avisaste que no vas (trabajo)' : 'Avisaste que no vas'}</span>
        {d.open && <button type="button" onClick={() => setEditing(true)}>Cambiar</button>}
      </div>
    );
  }
  if (!d.open) return null;
  const [y, m, dd] = date.split('-').map(Number);
  const day = DOW[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
  return (
    <div className="answer-box">
      <p className="ask">¿Vas el {day}?</p>
      {why ? (
        <div className="vg">
          <button type="button" className="no" disabled={busy} onClick={() => answer('trabajo')}>Por trabajo</button>
          <button type="button" className="no" disabled={busy} onClick={() => answer('no_va')}>Otro motivo</button>
        </div>
      ) : (
        <div className="vg">
          <button type="button" className="si" disabled={busy} onClick={() => answer('va')}>✓ Voy</button>
          <button type="button" className="no" disabled={busy} onClick={() => setWhy(true)}>✕ No voy</button>
        </div>
      )}
    </div>
  );
}

/** Inicio del jugador: próximo partido, liga, rendimiento y últimos resultados de su categoría principal. */
export default function Club() {
  const me = useMe();
  const categoryId = me.categoryIds?.[0] ?? '';
  const list = useAsync(() => (categoryId ? api.matches.list(categoryId) : Promise.resolve({ items: [] as MatchListItem[] })), [categoryId]);
  const league = useAsync(() => (categoryId ? api.league(categoryId).catch(() => null) : Promise.resolve(null)), [categoryId]);
  if (!categoryId) return <div className="panel"><p className="muted">Todavía no estás inscrito en una categoría esta temporada. Habla con el secretario.</p></div>;
  const items = list.data?.items ?? [];
  // Un partido anterior sin resultado no es "el próximo": taparía el que hay que confirmar.
  const next = items.find((m) => !m.played && m.date >= todayInChile());
  const played = items.filter((m) => m.played).slice(0, 5);
  const crests = league.data && league.data.configured ? league.data.crests : {};
  return (
    <section className="partidos club-jugador">
      {list.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {!list.data && !list.error && <EsqueletoPartido />}
      {next && <Hero m={next} today={todayInChile()} rivalCrest={crests[next.rival] ?? null} actions={false} extra={<MyAnswer matchId={next.id} date={next.date} onChange={list.reload} />} />}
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
