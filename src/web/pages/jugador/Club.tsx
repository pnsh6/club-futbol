import { useState } from 'react';
import { Link } from 'react-router';
import { todayInChile } from '../../../shared/dates';
import { availabilityOpen } from '../../../shared/formations';
import { crestFor, tableWindow, teamKey, teamLabel } from '../../../shared/league';
import { timeLabel } from '../../../shared/matches';
import type { MatchListItem, MatchStats } from '../../../shared/types';
import { ApiFailure, api, failureText, type LeagueResponse } from '../../api';
import { useMe } from '../../auth';
import { CLUB } from '../../club';
import { Carrusel } from '../../components/Carrusel';
import { CategoryTabs, useCategory } from '../../components/CategoryTabs';
import { EsqueletoPanel, EsqueletoPartido, Hueso } from '../../components/Esqueleto';
import { dayDate } from '../../labels';
import { useToast } from '../../toast';
import { useAsync } from '../../useAsync';
import { Crest, RESULT_LABEL, countdown, scoreOf } from '../Partidos';

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTH = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "2027-05-15" -> { day: "SÁB 15", month: "mayo" } */
function bigDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return { day: `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].slice(0, 3).toUpperCase()} ${d}`, month: MONTH[m - 1] };
}

/** "¿Vas el sábado?" con Voy / No voy. Después muestra la respuesta y deja cambiarla. */
function MyAnswer({ matchId, date, near, onChange }: { matchId: string; date: string; near: boolean; onChange: () => void }) {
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
      <p className="ask">¿Vas el {day}{near ? '' : ` ${dd}`}?</p>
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

function Teams({ m, crest, children }: { m: MatchListItem; crest: string | null; children: React.ReactNode }) {
  return (
    <div className="teams">
      <div><Crest url={CLUB.logo} name={CLUB.name} /><strong>{CLUB.short}</strong></div>
      <div className="when">{children}</div>
      <div><Crest url={crest} name={m.rival} /><strong>{m.rival}</strong></div>
    </div>
  );
}

/** Marca un partido de otra categoría, a la que el jugador va de apoyo. */
const Apoyo = ({ m }: { m: MatchListItem }) => <small className="apoyo">Apoyo a {m.categoryName}</small>;

/** Partido ya pasado: resultado y si el jugador jugó. Se abre el resumen al tocarla. */
function PastCard({ m, crest, support }: { m: MatchListItem; crest: string | null; support: boolean }) {
  const s = scoreOf(m);
  const did = !m.mine?.attended ? 'No jugaste' : ['Jugaste', m.mine.goals > 0 && plural(m.mine.goals, 'gol', 'goles')].filter(Boolean).join(' · ');
  const body = (
    <>
      <div className="cc-head"><span>{m.played ? 'Jugado' : 'Sin resultado'}{support && <Apoyo m={m} />}</span>{s && <span className={`res ${s.result}`}>{RESULT_LABEL[s.result]}</span>}</div>
      <Teams m={m} crest={crest}>{s?.text ?? '–'}<small>{dayDate(m.date)}</small></Teams>
      <div className="cc-foot">{m.played ? <><span>{did}</span><b>Ver resumen ›</b></> : <span>El club aún no carga el resultado</span>}</div>
    </>
  );
  return m.played
    ? <Link className="cc" to={`/club/partidos/${m.id}`} aria-label={`Resumen ${CLUB.short} ${s?.text ?? ''} ${m.rival}, ${dayDate(m.date)}`}>{body}</Link>
    : <article className="cc">{body}</article>;
}

/** Partido por jugar. El de esta semana va realzado; el próximo siempre deja confirmar. */
function NextCard({ m, crest, support, today, hot, first, onChange }: { m: MatchListItem; crest: string | null; support: boolean; today: string; hot: boolean; first: boolean; onChange: () => void }) {
  const d = bigDate(m.date);
  const facts = [m.presentationTime && [timeLabel(m.presentationTime), 'Presentación'], m.kickoffTime && [timeLabel(m.kickoffTime), 'Partido'], m.field && [m.field, 'Cancha']].filter(Boolean) as [string, string][];
  return (
    <article className={hot ? 'hero' : 'cc'} aria-label={`Partido con ${m.rival}, ${dayDate(m.date)}`}>
      <div className="cc-head"><span>{hot ? 'Esta semana' : first ? 'Próximo partido' : 'Por jugar'}{support && <Apoyo m={m} />}</span><span>{countdown(today, m.date)}</span></div>
      <Teams m={m} crest={crest}>{d.day}<small>{d.month}</small></Teams>
      <div className="cc-facts">{facts.length ? facts.map(([v, k]) => <div key={k}><b>{v}</b><span>{k}</span></div>) : <span>Hora y cancha por confirmar</span>}</div>
      {(hot || first) && (
        <>
          <MyAnswer matchId={m.id} date={m.date} near={hot} onChange={onChange} />
          <p className="cc-count">{plural(m.counts.va, 'va', 'van')} · {m.counts.no_va} no {m.counts.no_va === 1 ? 'va' : 'van'} · {m.counts.por_confirmar} por confirmar</p>
        </>
      )}
    </article>
  );
}

/** Lugar del equipo y tabla corta de la liga, que se abre completa. */
function Tabla({ league, failed, loading, stats }: { league: LeagueResponse | null; failed: boolean; loading: boolean; stats: MatchStats | null }) {
  const [all, setAll] = useState(false);
  if (loading) return <EsqueletoPanel lineas={5} texto="Cargando tabla de la liga…" />;
  const d = league?.configured ? league : null;
  const us = d?.team ? teamKey(d.team) : '';
  const group = d?.groups.find((g) => g.rows.some((r) => teamKey(r.team) === us)) ?? null;
  const row = group?.rows.find((r) => teamKey(r.team) === us) ?? null;
  const t = stats?.team;
  const n = row ? { pts: row.pts, pj: row.pj } : t ? { pts: t.won * 3 + t.drawn, pj: t.played } : { pts: 0, pj: 0 };
  return (
    <>
      <h2 className="sec">Liga{stats?.seasonName ? ` ${stats.seasonName}` : ''}</h2>
      <div className="panel">
        {n.pj > 0 && (
          <div className="lug">
            {row && <b>{row.pos}°</b>}
            <div><strong>{row && group ? `de ${group.rows.length} equipos` : plural(n.pts, 'punto', 'puntos')}</strong>
              <span className="muted">{row ? `${plural(n.pts, 'punto', 'puntos')} en ` : 'en '}{plural(n.pj, 'partido', 'partidos')}</span></div>
            {t && t.last5.length > 0 && <div className="form" role="img" aria-label={`Últimos ${t.last5.length}: ${t.last5.map((r) => RESULT_LABEL[r]).join(', ')}`}>{t.last5.map((r, i) => <span key={i} className={r}>{r}</span>)}</div>}
          </div>
        )}
        {row && group ? (
          <>
            <table className="tbl">
              <thead><tr><th>#</th><th>Club</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead>
              <tbody>
                {(all ? group.rows : tableWindow(group.rows, group.rows.indexOf(row))).map((r) => (
                  <tr key={r.team} className={r === row ? 'us' : ''}>
                    <td>{r.pos}</td>
                    <td><span className="tteam"><Crest url={r === row ? CLUB.logo : r.crest} name={r.team} className="tcrest" />{r === row ? CLUB.short : teamLabel(r.team)}</span></td>
                    <td>{r.pj}</td><td>{r.dg > 0 ? `+${r.dg}` : r.dg}</td><td><strong>{r.pts}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {group.rows.length > 5 && <button type="button" className="link more-row" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Ver menos' : 'Ver tabla completa'}</button>}
          </>
        ) : <p className="muted">{failed ? 'No se pudo leer la tabla de la liga. Intenta más tarde.' : n.pj > 0 ? 'La tabla de la liga todavía no está disponible.' : 'La tabla aparece cuando parta el campeonato.'}</p>}
      </div>
    </>
  );
}

/** Los 5 que más goles llevan; si el jugador tiene goles y queda fuera, aparece al final con su lugar. */
function Goleadores({ stats, playerId }: { stats: MatchStats | null; playerId: string | null }) {
  const own = (stats?.players ?? []).filter((p) => p.goals > 0).map((p) => ({ id: p.playerId as string | null, name: p.name, goals: p.goals }));
  const all = (own.length ? own : (stats?.league?.goals ?? []).map((p) => ({ id: p.playerId, name: p.name, goals: p.value })))
    .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, 'es')).map((p, i) => ({ ...p, rank: i + 1, me: p.id !== null && p.id === playerId }));
  if (all.length === 0) return null;
  return (
    <>
      <h2 className="sec">Goleadores del equipo</h2>
      <div className="panel tight">
        <ol className="plain lead">
          {all.filter((p) => p.rank <= 5 || p.me).map((p) => (
            <li key={p.id ?? p.name} className={p.me ? 'me' : undefined}><span className="rk">{p.rank}</span><span className="nm">{p.name}{p.me && ' (tú)'}</span>
              <span className="bar2" aria-hidden="true"><i style={{ width: `${(p.goals / all[0].goals) * 100}%` }} /></span><span className="v">{p.goals}</span></li>
          ))}
        </ol>
      </div>
    </>
  );
}

/** Inicio del jugador: sus partidos en carrusel, la liga y los goleadores, por cada categoría en que está inscrito. */
export default function Club() {
  const me = useMe();
  const ids = me.categoryIds ?? [];
  const cats = useAsync(() => (ids.length > 1 ? api.categories.list() : Promise.resolve({ items: [] })), [ids.join()]);
  const [categoryId, setCategory] = useCategory(ids.map((id) => ({ id })), false);
  // Se leen todas sus categorías: la pestaña que no está abierta avisa si falta confirmar.
  // Los de apoyo a otra categoría van junto a los de la principal.
  const lists = useAsync(async () => {
    const [support, ...own] = await Promise.all([api.matches.support().catch(() => ({ items: [] as MatchListItem[] })), ...ids.map((id) => api.matches.list(id))]);
    return (own.length ? own : [{ items: [] as MatchListItem[] }]).map((l, i) => (i === 0 ? [...l.items, ...support.items] : l.items).sort((a, b) => a.date.localeCompare(b.date) || (a.kickoffTime ?? '').localeCompare(b.kickoffTime ?? '')));
  }, [ids.join()]);
  const league = useAsync(() => (categoryId ? api.league(categoryId).then((data) => ({ data, failed: false }), () => ({ data: null, failed: true })) : Promise.resolve(null)), [categoryId]);
  const stats = useAsync(() => (categoryId ? api.matches.stats(categoryId).catch(() => null) : Promise.resolve(null)), [categoryId]);
  const items = lists.data?.[Math.max(ids.indexOf(categoryId), 0)] ?? [];
  if (!categoryId && !lists.loading && items.length === 0) return <div className="panel"><p className="muted">Todavía no estás inscrito en una categoría esta temporada. Habla con el secretario.</p></div>;

  const today = todayInChile();
  const upcoming = (m: MatchListItem) => !m.played && m.date >= today;
  /** Se puede confirmar el próximo y todos los de esta semana. */
  const pending = ids.filter((_, i) => (lists.data?.[i] ?? []).filter(upcoming)
    .some((m, k) => (k === 0 || availabilityOpen(today, m.date)) && m.mine?.status === 'por_confirmar' && !m.mine.blocked));
  const next = items.findIndex(upcoming);
  const crests = league.data?.data?.configured ? league.data.data.crests : {};
  const names = new Map((cats.data?.items ?? []).map((c) => [c.id, c.name]));
  return (
    <section className="partidos club-jugador">
      {ids.length > 1 && cats.data && <CategoryTabs cats={ids.map((id) => ({ id, name: names.get(id) ?? '' }))} value={categoryId} onChange={setCategory} pending={pending} />}
      {lists.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {!lists.data && !lists.error && <EsqueletoPartido />}
      {lists.data && items.length === 0 && (
        <div className="panel empty"><h2>Todavía no hay partidos</h2><p className="muted">Cuando el club publique el próximo, aquí confirmas si vas.</p></div>
      )}
      {items.length > 0 && (
        <Carrusel key={categoryId} className="cc-car" start={next >= 0 ? next : items.length - 1} mark={next}>
          {items.map((m, i) => (upcoming(m)
            ? <NextCard key={m.id} m={m} support={!ids.includes(m.categoryId)} crest={crestFor(crests, m.rival)} today={today} hot={availabilityOpen(today, m.date)} first={i === next} onChange={lists.reload} />
            : <PastCard key={m.id} m={m} support={!ids.includes(m.categoryId)} crest={crestFor(crests, m.rival)} />))}
        </Carrusel>
      )}
      {categoryId && <Tabla key={`t-${categoryId}`} league={league.data?.data ?? null} failed={Boolean(league.data?.failed)} loading={league.loading && !league.data} stats={stats.data ?? null} />}
      <Goleadores stats={stats.data ?? null} playerId={me.playerId} />
    </section>
  );
}
