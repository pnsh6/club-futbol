import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { availabilityOpen, mondayOf } from '../../shared/formations';
import { crestFor, tableWindow, teamKey, teamLabel } from '../../shared/league';
import { GROUP_ICON, GROUP_LABEL, GROUP_ORDER, positionGroup, timeLabel } from '../../shared/matches';
import type { MatchListItem, SquadPlayer } from '../../shared/types';
import { api } from '../api';
import { CLUB } from '../club';
import { useAsync } from '../useAsync';
import { pageAllowed, useMe } from '../auth';
import { dayDate } from '../labels';
import { BallIcon } from '../components/Icons';
import { Crest, countdown } from './Partidos';
import { CategoryTabs, useCategory } from '../components/CategoryTabs';
import { EsqueletoLista, EsqueletoPanel, EsqueletoPartido } from '../components/Esqueleto';

const ddmm = (date: string) => { const [, m, d] = date.split('-'); return `${d}/${m}`; };

function Teams({ m, rivalCrest, score }: { m: MatchListItem; rivalCrest: string | null; score?: boolean }) {
  return (
    <div className="mc-teams">
      <div><span className="cw"><Crest url={CLUB.logo} name={CLUB.name} />{score && <b className="gb" aria-label={`${CLUB.short} ${m.goalsFor}`}>{m.goalsFor}</b>}</span><strong>{CLUB.short}</strong></div>
      <div className="mc-when"><b>{ddmm(m.date)}</b><small>{[m.kickoffTime && timeLabel(m.kickoffTime), m.field && `Cancha ${m.field}`].filter(Boolean).join(' · ')}</small></div>
      <div><span className="cw"><Crest url={rivalCrest} name={m.rival} />{score && <b className="gb" aria-label={`${m.rival} ${m.goalsAgainst}`}>{m.goalsAgainst}</b>}</span><strong>{m.rival}</strong></div>
    </div>
  );
}

function Bar({ m }: { m: MatchListItem }) {
  const total = m.counts.va + m.counts.no_va + m.counts.por_confirmar || 1;
  const w = (n: number) => `${(n / total) * 100}%`;
  return (
    <div className="prog thin" aria-hidden="true">
      <i style={{ width: w(m.counts.va), background: '#5fd38d' }} /><i style={{ width: w(m.counts.no_va), background: '#ff8a80' }} />
      <i style={{ width: w(m.counts.por_confirmar), background: 'rgba(255,255,255,.55)' }} />
    </div>
  );
}

/** Tarjeta del carrusel: jugado, próximo o siguiente. Todas con la misma estructura y alto. */
function MatchCard({ m, kind, today, rivalCrest }: { m: MatchListItem; kind: 'jugado' | 'proximo' | 'futuro'; today: string; rivalCrest: string | null }) {
  const open = kind === 'proximo' || (kind === 'futuro' && availabilityOpen(today, m.date));
  const canPlan = useMe().role !== 'pf';
  const plan = canPlan ? `/deportivo/entrenador/partidos/${m.id}/planificar` : `/deportivo/entrenador/partidos/${m.id}`;
  const who = `/deportivo/entrenador/partidos/${m.id}`;
  const head = kind === 'jugado' ? 'Jugado' : kind === 'proximo' ? 'Próximo partido' : 'Fecha siguiente';
  const scored = kind === 'jugado' && m.goalsFor !== null && m.goalsAgainst !== null;
  return (
    <article className={`mc ${kind}`} aria-label={`${head} vs ${m.rival} ${ddmm(m.date)}`}>
      <div className="mc-head"><span>{head}</span>{kind !== 'jugado' && <span className="cd">{countdown(today, m.date)}</span>}</div>
      {kind === 'jugado' ? <Teams m={m} rivalCrest={rivalCrest} score={scored} /> : <Link className="mc-link" to={who} aria-label={`Quién va vs ${m.rival}`}><Teams m={m} rivalCrest={rivalCrest} /></Link>}
      {open && <Bar m={m} />}
      <div className="mc-foot">
        {kind === 'jugado' ? (
          <><span><b>{m.attended}</b> jugaron · <b>{m.yellows}</b> {m.yellows === 1 ? 'amarilla' : 'amarillas'} · <b>{m.reds}</b> {m.reds === 1 ? 'roja' : 'rojas'}</span><Link to={`/deportivo/partidos/${m.id}`}>Ver resumen ›</Link></>
        ) : open ? (
          <><span><b>{m.counts.va}</b> van · <b>{m.counts.no_va}</b> no van · <b>{m.counts.por_confirmar}</b> por confirmar</span><Link to={plan} aria-label={canPlan ? 'Planificar partido' : 'Ver quién va'}>{canPlan ? 'Planificar ›' : 'Quién va ›'}</Link></>
        ) : (
          <span>Disponibilidad desde el lunes {ddmm(mondayOf(m.date))}</span>
        )}
      </div>
    </article>
  );
}

function Carousel({ items, today, crests }: { items: MatchListItem[]; today: string; crests: Record<string, string> }) {
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const nextIdx = sorted.findIndex((m) => !m.played);
  const start = nextIdx >= 0 ? nextIdx : sorted.length - 1;
  const [at, setAt] = useState(start);
  const ref = useRef<HTMLDivElement>(null);
  const go = (i: number, smooth = true) => {
    const el = ref.current?.children[i] as HTMLElement | undefined;
    if (el && ref.current) ref.current.scrollTo?.({ left: el.offsetLeft - ref.current.offsetLeft - 12, behavior: smooth ? 'smooth' : 'auto' });
    setAt(i);
  };
  useLayoutEffect(() => { go(start, false); }, [start, items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const c = ref.current; if (!c) return;
    const kids = Array.from(c.children) as HTMLElement[];
    const mid = c.scrollLeft + c.clientWidth / 2;
    let best = 0, dist = Infinity;
    kids.forEach((k, i) => { const d = Math.abs(k.offsetLeft - c.offsetLeft + k.clientWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
    setAt(best);
  };
  if (sorted.length === 0) return <div className="panel empty"><p>No hay partidos todavía.</p></div>;
  return (
    <div className="mcar-wrap">
      <div className="mcar" ref={ref} onScroll={onScroll}>
        {sorted.map((m, i) => <MatchCard key={m.id} m={m} today={today} rivalCrest={crestFor(crests, m.rival)} kind={m.played ? 'jugado' : i === nextIdx ? 'proximo' : 'futuro'} />)}
      </div>
      <div className="mcar-nav">
        <button type="button" className="link" aria-label="Partido anterior" disabled={at <= 0} onClick={() => go(at - 1)}>‹</button>
        <div className="dots" aria-hidden="true">{sorted.map((m, i) => <i key={m.id} className={i === at ? 'on' : i === nextIdx ? 'nx' : ''} />)}</div>
        <button type="button" className="link" aria-label="Partido siguiente" disabled={at >= sorted.length - 1} onClick={() => go(at + 1)}>›</button>
      </div>
    </div>
  );
}

/** Lugar en la tabla y números de la liga (si no hay tabla, los de nuestras planillas). */
export function Liga({ categoryId }: { categoryId: string }) {
  const lg = useAsync(() => api.league(categoryId).catch(() => null), [categoryId]);
  const st = useAsync(() => api.matches.stats(categoryId).catch(() => null), [categoryId]);
  const d = lg.data && lg.data.configured ? lg.data : null;
  const us = d?.team ? teamKey(d.team) : '';
  const group = d?.groups.find((g) => g.rows.some((r) => teamKey(r.team) === us));
  const row = group?.rows.find((r) => teamKey(r.team) === us);
  const t = st.data?.team;
  const n = row ? { pj: row.pj, g: row.pg, e: row.pe, p: row.pp, gf: row.gf, gc: row.gc, pts: row.pts }
    : t && t.played ? { pj: t.played, g: t.won, e: t.drawn, p: t.lost, gf: t.goalsFor, gc: t.goalsAgainst, pts: t.won * 3 + t.drawn } : null;
  if (!n) return lg.loading || st.loading ? <EsqueletoPanel lineas={4} texto="Cargando liga…" /> : null;
  const avg = (x: number) => (n.pj ? x / n.pj : 0).toLocaleString('es-CL', { maximumFractionDigits: 1 });
  const rend = n.pj ? Math.round((n.pts / (n.pj * 3)) * 100) : 0;
  return (
    <>
      <h2 className="sec">Liga{st.data?.seasonName ? ` ${st.data.seasonName}` : ''}</h2>
      <div className="panel liga">
        <div className="kpis k4">
          <div><b>{row && group ? `${row.pos}°/${group.rows.length}` : '–'}</b><span>Posición</span></div>
          <div><b>{rend}%</b><span>Rendimiento</span></div>
          <div><b>{avg(n.gf)}</b><span>Prom. GF</span></div>
          <div><b>{avg(n.gc)}</b><span>Prom. GC</span></div>
        </div>
        {row && group && (
          <div className="tbl-wrap">
            <table className="tbl lt">
              <thead><tr><th>#</th><th>Club</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th></tr></thead>
              <tbody>
                {tableWindow(group.rows, group.rows.indexOf(row)).map((r) => (
                  <tr key={r.team} className={r === row ? 'us' : ''}>
                    <td>{r.pos}</td>
                    <td><span className="tteam"><Crest url={r === row ? CLUB.logo : r.crest} name={r.team} className="tcrest" /><span className="tn">{r === row ? CLUB.short : teamLabel(r.team)}</span></span></td>
                    <td>{r.pj}</td><td>{r.pg}</td><td>{r.pe}</td><td>{r.pp}</td><td>{r.gf}</td><td>{r.gc}</td><td>{r.dg > 0 ? `+${r.dg}` : r.dg}</td><td><strong>{r.pts}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <span className="muted small">{row ? 'Datos de la tabla de la liga' : 'Según nuestras planillas (la liga no tiene tabla)'}</span>
      </div>
    </>
  );
}

function condition(p: SquadPlayer) {
  if (p.injured) return <span className="cond" title="Lesionado">♿ lesionado</span>;
  if (p.suspended) return <span className="cond" title="Suspendido">🟥 suspendido</span>;
  if (p.blocked) return <span className="cond" title="No habilitado por secretaría">🚫 no habilitado</span>;
  if (p.yellows === 2) return <span className="cond" aria-label="2 amarillas" title="2 amarillas: con la 3ª se pierde 1 fecha">🟨🟨</span>;
  return null;
}

/** Plantel por posición principal, cada grupo desplegable con todos sus jugadores. */
function Plantel({ categoryId }: { categoryId: string }) {
  const sq = useAsync(() => api.coach.squad(categoryId), [categoryId]);
  if (sq.error) return <p className="error" role="alert">No se pudo cargar el plantel.</p>;
  if (!sq.data) return <EsqueletoLista texto="Cargando plantel…" />;
  const groups = GROUP_ORDER.map((g) => ({ g, list: sq.data!.players.filter((p) => positionGroup(p.position, p.positionName) === g) })).filter((x) => x.list.length);
  const n = sq.data.players.length;
  const out = sq.data.players.filter((p) => p.injured || p.suspended || p.blocked).length;
  return (
    <>
      <h2 className="sec">Plantel · {n} jugadores{out ? ` · ${out} fuera` : ''}</h2>
      <div className="panel plantel-dt">
        {groups.map(({ g, list }) => {
          const ok = list.filter((p) => !p.injured && !p.suspended && !p.blocked).length;
          return (
            <details key={g} className="pg">
              <summary><span>{GROUP_ICON[g]} {GROUP_LABEL[g]}</span><b>{ok === list.length ? list.length : `${ok} de ${list.length}`}</b></summary>
              <ul className="plain">
                {list.map((p) => (
                  <li key={p.playerId}>
                    <Link to={`/deportivo/entrenador/jugadores/${p.playerId}`}>
                      <span className="nm">{p.name}{p.positionName && <em> · {p.positionName}</em>}</span>
                      {condition(p)}
                      <span className="pst">{p.played} PJ · {p.goals} ⚽</span><span aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
        {groups.length === 0 && <p className="muted">No hay jugadores inscritos en esta categoría.</p>}
      </div>
    </>
  );
}

/** Para quien también ve Partidos: una línea con el próximo partido (la tarjeta grande y la liga viven en Partidos). */
function NextLine({ items }: { items: MatchListItem[] }) {
  const me = useMe();
  const next = [...items].sort((a, b) => a.date.localeCompare(b.date)).find((m) => !m.played);
  if (!next) return <div className="panel"><p className="muted">No hay partidos por jugar.</p></div>;
  const plan = `/deportivo/entrenador/partidos/${next.id}/planificar`;
  const canPlan = pageAllowed(me.role, plan) && me.role !== 'directorio';
  return (
    <div className="panel next-line">
      <span className="mi" aria-hidden="true"><BallIcon /></span>
      <Link className="grow" to={`/deportivo/entrenador/partidos/${next.id}`}>
        <b>vs {next.rival} · {dayDate(next.date)}</b>
        <span className="muted small">{next.counts.va} van · {next.counts.no_va} no van · {next.counts.por_confirmar} por confirmar</span>
      </Link>
      {canPlan ? <Link className="btn sm" to={plan}>Planificar</Link> : <Link className="btn sm" to={`/deportivo/entrenador/partidos/${next.id}`}>Quién va</Link>}
    </div>
  );
}

/** Deportivo › Entrenador: carrusel de partidos, liga y plantel. Nunca muestra cuotas.
 *  DT y PF ven todo aquí; el resto del staff ve solo la línea del próximo partido y el plantel. */
export default function Entrenador() {
  const me = useMe();
  const cats = useAsync(() => api.categories.list(), []);
  const active = (cats.data?.items ?? []).filter((c) => c.active && (!me.categoryIds || me.categoryIds.includes(c.id)));
  const [categoryId, setChosen] = useCategory(active, false);
  const list = useAsync(() => (categoryId ? api.matches.list(categoryId) : Promise.resolve({ items: [] as MatchListItem[] })), [categoryId]);
  const league = useAsync(() => (categoryId ? api.league(categoryId).catch(() => null) : Promise.resolve(null)), [categoryId]);
  const crests = league.data && league.data.configured ? league.data.crests : {};
  const coach = me.role === 'dt' || me.role === 'pf';

  return (
    <section className="partidos coach">
      <CategoryTabs cats={active} value={categoryId} onChange={setChosen} />
      {list.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {list.loading && !list.error && <EsqueletoPartido />}
      {!list.loading && list.data && (coach ? <Carousel items={list.data.items} today={todayInChile()} crests={crests} /> : <NextLine items={list.data.items} />)}
      {categoryId && coach && <Liga categoryId={categoryId} />}
      {categoryId && <Plantel categoryId={categoryId} />}
    </section>
  );
}
