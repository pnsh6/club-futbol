import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { canUse, type Role } from '../../shared/access';
import { crestFor, teamKey, type LeagueGroup, type LeagueRow } from '../../shared/league';
import { todayInChile } from '../../shared/dates';
import type { Category, MatchListItem } from '../../shared/types';
import { api } from '../api';
import { useMe } from '../auth';
import { clp, dayDate, missingText } from '../labels';
import { useAsync } from '../useAsync';
import { Hero } from './Partidos';
import { QuienPago } from '../components/QuienPago';
import { BallIcon, BankIcon, BellIcon, CashIcon, ChatIcon, ClockIcon, DocIcon, EyeIcon, KeyIcon, PlusIcon, ReceiptIcon, UsersIcon } from '../components/Icons';
import { useToast } from '../toast';
import { EsqueletoKpis, EsqueletoPanel, EsqueletoPartido } from '../components/Esqueleto';

/** Avisos pospuestos: clave → fecha (yyyy-mm-dd) desde la que vuelven a aparecer. */
const SNOOZE = 'club.snooze';
const snoozed = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SNOOZE) ?? '{}'); } catch { return {}; } };
const setSnooze = (key: string, until: string | null) => {
  const all = snoozed();
  if (until) all[key] = until; else delete all[key];
  localStorage.setItem(SNOOZE, JSON.stringify(all));
};

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "Viernes 11 de diciembre". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} de ${MONTHS[m - 1]}`;
}
const ddmm = (iso: string) => dayDate(iso);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const ok = <T,>(p: Promise<T>) => p.catch(() => null);

/** Qué partes de la home ve cada perfil (lo mismo que puede abrir en la app). */
export function homeParts(role: Role) {
  const get = (p: string) => canUse(role, 'GET', p);
  return {
    sport: get('/matches/x'),
    money: get('/fees/month') && get('/caja/summary'),
    admin: get('/players/x/sports'),
    users: role === 'admin',
    acts: role !== 'directorio',
  };
}

type Task = { key: string; icon: ReactNode; title: string; text: string; to: string; action: string };

function Kpi({ label, value, note, tone, to, bar }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'ok' | 'bad' | 'warn'; to: string; bar?: number }) {
  return (
    <Link className="kpi" to={to}>
      <span>{label}</span>
      <b>{value}</b>
      {note && <small className={tone}>{note}</small>}
      {bar !== undefined && <span className="kbar" aria-hidden="true"><i style={{ width: `${Math.round(bar * 100)}%` }} /></span>}
    </Link>
  );
}

/** Una sola tarjeta cuyo contenido se desliza: primero el total y luego una vista por serie. */
export function Carousel({ label, children, wide = false }: { label: string; children: ReactNode[]; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const onScroll = () => {
    const el = ref.current;
    if (!el || !el.firstElementChild) return;
    setAt(Math.min(children.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
  };
  const go = (i: number) => { const el = ref.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); setAt(i); };
  return (
    <div className={`pill-carousel${wide ? ' wide' : ''}`} role="region" aria-label={label}>
      <div className="track" ref={ref} onScroll={onScroll}>{children}</div>
      {children.length > 1 && (
        <div className="cdots">{children.map((_, i) => <button key={i} type="button" className={i === at ? 'on' : undefined} aria-label={`Ver ${i + 1} de ${children.length}`} onClick={() => go(i)} />)}</div>
      )}
    </div>
  );
}

type LeagueLine = { cat: Category; group: LeagueGroup; row: LeagueRow; rend: number | null };

function LeagueCard({ l }: { l: LeagueLine }) {
  return (
    <Link className="kpi liga-card" to="/deportivo">
      <span>Liga · {l.cat.name}</span>
      <b>{l.row.pos}° de {l.group.rows.length}</b>
      <small className={l.rend !== null ? 'ok' : undefined}>{l.rend !== null ? `Rendimiento ${l.rend}% · ${l.row.pts} pts` : `${l.row.pts} pts`}</small>
    </Link>
  );
}

export default function Inicio() {
  const me = useMe();
  const today = todayInChile();
  const parts = homeParts(me.role);
  const [paying, setPaying] = useState(false);
  const [, setTick] = useState(0);
  const toast = useToast();
  const { sport, money, admin, users, acts } = parts;

  const d = useAsync(async () => {
    const [players, matches, seasons, caja, userList, cats, proposals] = await Promise.all([
      ok(api.players.list({ status: 'todos' })),
      sport ? ok(api.matches.list()) : null,
      money ? ok(api.seasons.list()) : null,
      money ? ok(api.caja.summary()) : null,
      users ? ok(api.users.list()) : null,
      ok(api.categories.list()),
      admin ? ok(api.players.proposals()) : null,
    ]);
    const categories = (cats?.items ?? []).filter((c) => c.active);
    const season = seasons?.items.find((s) => s.isCurrent) ?? null;
    const month = Number(today.slice(5, 7));
    const fees = season ? await ok(api.fees.month(season.id, month)) : null;
    const items = matches?.items ?? [];
    const next = items.filter((m) => !m.played && m.date >= today).sort((a, b) => (a.date + (a.kickoffTime ?? '')).localeCompare(b.date + (b.kickoffTime ?? '')))[0] ?? null;
    const leagues = sport ? await Promise.all(categories.map((c) => ok(api.league(c.id)))) : [];
    return { players: players?.items ?? null, matches: items, next, categories, leagues, fees, caja, userList, month, proposals: proposals?.items ?? [] };
  }, [me.id]);

  const x = d.data;
  const list = x?.players ?? [];
  const current = list.filter((p) => p.status !== 'baja');
  const injured = current.filter((p) => p.status === 'lesionado').length;
  const debtors = list.filter((p) => p.fee.status === 'atrasado');
  const debt = debtors.reduce((a, p) => a + (p.fee.amountDue ?? 0), 0);
  const docs = current.filter((p) => p.docsAlert);
  const incomplete = current.filter((p) => p.missing?.length);
  const noSheet = (x?.matches ?? []).filter((m) => !m.played && m.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const played = (x?.matches ?? []).filter((m) => m.played);

  const cats = x?.categories ?? [];
  // Liga: lugar en la tabla de cada serie que tiene la liga configurada.
  const leagueLines: LeagueLine[] = [];
  cats.forEach((cat, i) => {
    const lg = x?.leagues[i];
    if (!lg || !lg.configured || !lg.team) return;
    const us = teamKey(lg.team);
    const group = lg.groups.find((g) => g.rows.some((r) => teamKey(r.team) === us));
    const row = group?.rows.find((r) => teamKey(r.team) === us);
    if (group && row) leagueLines.push({ cat, group, row, rend: row.pj ? Math.round((row.pts / (row.pj * 3)) * 100) : null });
  });
  const nextLg = x?.next ? x.leagues[cats.findIndex((c) => c.id === x.next!.categoryId)] : null;
  const rivalCrest = x?.next && nextLg?.configured ? crestFor(nextLg.crests, x.next.rival) : null;
  const inCat = (p: { categories: { name: string }[] }, cat: Category) => p.categories.some((c) => c.name === cat.name);

  // Cuotas del mes.
  const feeRows = (x?.fees?.rows ?? []).filter((r) => r.state !== 'sin_cobro');
  const feePaid = feeRows.filter((r) => r.state === 'pagado').length;
  const feeMissing = feeRows.reduce((a, r) => a + r.due, 0);
  // Gastos que vencen en los próximos 7 días o ya vencieron.
  const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  const dueSoon = (x?.caja?.upcoming ?? []).filter((u) => u.overdue || u.dueOn <= week);

  const next = x?.next ?? null;
  const tasks: Task[] = [];
  if (sport && next && next.counts.por_confirmar > 0)
    tasks.push({ key: 'conf', icon: <ChatIcon />, title: 'Confirmaciones del partido', text: `${plural(next.counts.por_confirmar, 'jugador sin responder', 'jugadores sin responder')} · ${next.rival} ${ddmm(next.date)}`, to: `/deportivo/partidos/${next.id}`, action: 'Revisar' });
  if (admin && docs.length)
    tasks.push({ key: 'docs', icon: <DocIcon />, title: 'Documentos vencidos o por vencer', text: `${docs[0].shortName}${docs.length > 1 ? ` y ${plural(docs.length - 1, 'más', 'más')}` : ''}`, to: '/plantel?docs=alerta', action: 'Revisar' });
  if (admin && x?.proposals.length)
    tasks.push({ key: 'propuestas', icon: <UsersIcon />, title: 'Propuestas de jugadores', text: `${plural(x.proposals.length, 'jugador indicó', 'jugadores indicaron')} su posición o antigüedad`, to: '/propuestas', action: 'Revisar' });
  if (admin && incomplete.length)
    tasks.push({ key: 'fichas', icon: <DocIcon />, title: incomplete.length === 1 ? 'Ficha incompleta' : `${incomplete.length} fichas incompletas`, text: incomplete.length === 1 ? `${incomplete[0].shortName}: falta ${missingText(incomplete[0].missing!)}` : 'Faltan datos de contacto, posición o ingreso', to: '/plantel?ficha=incompleta', action: 'Revisar' });
  if (sport && noSheet.length)
    tasks.push({ key: 'planilla', icon: <ReceiptIcon />, title: noSheet.length === 1 ? 'Planilla sin subir' : `${noSheet.length} planillas sin subir`, text: `vs ${noSheet[0].rival} · ${ddmm(noSheet[0].date)}`, to: `/deportivo/partidos/${noSheet[0].id}${me.role === 'directorio' ? '' : '/planilla'}`, action: 'Subir' });
  if (money && debtors.length)
    tasks.push({ key: 'cuotas', icon: <CashIcon />, title: 'Cuotas atrasadas', text: `${plural(debtors.length, 'jugador debe', 'jugadores deben')} · ${clp(debt)}`, to: '/finanzas/jugadores?deudores=1', action: 'Recordar' });
  if (money && dueSoon.length) {
    const u = dueSoon[0];
    const many = dueSoon.length > 1;
    const sum = dueSoon.reduce((a, g) => a + g.amount, 0);
    tasks.push({ key: 'gasto', icon: <BankIcon />, title: many ? `${dueSoon.length} ${dueSoon.every((g) => g.overdue) ? 'gastos atrasados' : 'gastos por pagar'}` : u.overdue ? 'Gasto atrasado' : 'Gasto por pagar', text: many ? `Suman ${clp(sum)} · el más antiguo venció ${ddmm(u.dueOn)}` : `${u.description}${u.of ? ` · cuota ${u.seq} de ${u.of}` : ''} · ${clp(u.amount)} · ${u.overdue ? 'venció' : 'vence'} ${ddmm(u.dueOn)}`, to: many ? '/finanzas/caja/pendientes' : `/finanzas/caja/gastos/${u.expenseId}`, action: many ? 'Ver y pagar' : 'Pagar' });
  }
  const access = x?.userList?.players;
  if (users && access && access.total > access.withAccess)
    tasks.push({ key: 'acceso', icon: <KeyIcon />, title: 'Sin acceso a la app', text: `${plural(access.total - access.withAccess, 'jugador aún no recibe', 'jugadores aún no reciben')} su código`, to: '/usuarios/jugadores', action: 'Enviar' });

  const K = {
    jug: <Kpi key="jug" label="Jugadores activos · Total" value={current.length} note={injured ? plural(injured, 'lesionado', 'lesionados') : 'Nadie lesionado'} tone={injured ? 'warn' : 'ok'} to="/plantel" />,
    cuotas: feeRows.length
      ? <Kpi key="cuotas" label={`Cuotas de ${MONTHS[(x?.month ?? 1) - 1]} · Total`} value={`${feePaid} de ${feeRows.length}`} note={feeMissing ? `Faltan ${clp(feeMissing)}` : 'Todas pagadas'} tone={feeMissing ? 'bad' : 'ok'} bar={feePaid / feeRows.length} to="/finanzas" />
      : <Kpi key="cuotas" label="Cuotas" value="–" note="Sin cuota este mes" to="/finanzas" />,
    caja: <Kpi key="caja" label="Disponible en caja" value={x?.caja ? clp(x.caja.available) : '–'} note={x?.caja ? `Por pagar ${clp(x.caja.pending)}` : undefined} to="/finanzas/caja" />,
    deudores: <Kpi key="deudores" label="Con cuotas atrasadas" value={debtors.length} note={debt ? `Deben ${clp(debt)}` : 'Nadie debe'} tone={debt ? 'bad' : 'ok'} to="/finanzas/jugadores?deudores=1" />,
    porPagar: <Kpi key="porPagar" label="Gastos por pagar" value={x?.caja ? clp(x.caja.pending) : '–'} note={x?.caja?.overdue ? `Atrasado ${clp(x.caja.overdue)}` : 'Nada atrasado'} tone={x?.caja?.overdue ? 'bad' : 'ok'} to="/finanzas/caja" />,
    docs: <Kpi key="docs" label="Documentos" value={docs.length} note={docs.length ? 'vencidos o por vencer' : 'Todo vigente'} tone={docs.length ? 'bad' : 'ok'} to="/plantel?docs=alerta" />,
    jugados: <Kpi key="jugados" label="Partidos jugados" value={played.length} note={`${played.filter((m) => (m.goalsFor ?? 0) > (m.goalsAgainst ?? 0)).length} G · ${played.filter((m) => m.goalsFor !== null && m.goalsFor === m.goalsAgainst).length} E · ${played.filter((m) => (m.goalsFor ?? 0) < (m.goalsAgainst ?? 0)).length} P`} to="/deportivo" />,
  };
  const monthName = MONTHS[(x?.month ?? 1) - 1];
  const jugCards = [K.jug, ...cats.flatMap((cat) => {
    const ps = current.filter((p) => inCat(p, cat));
    if (!ps.length) return [];
    const inj = ps.filter((p) => p.status === 'lesionado').length;
    return [<Kpi key={cat.id} label={`Jugadores · ${cat.name}`} value={ps.length} note={inj ? plural(inj, 'lesionado', 'lesionados') : 'Nadie lesionado'} tone={inj ? 'warn' : 'ok'} to="/plantel" />];
  })];
  const feeCards = [K.cuotas, ...(feeRows.length ? cats.flatMap((cat) => {
    const rs = feeRows.filter((r) => r.categoryName === cat.name);
    if (!rs.length) return [];
    const paid = rs.filter((r) => r.state === 'pagado').length;
    const miss = rs.reduce((a, r) => a + r.due, 0);
    return [<Kpi key={cat.id} label={`Cuotas de ${monthName} · ${cat.name}`} value={`${paid} de ${rs.length}`} note={miss ? `Faltan ${clp(miss)}` : 'Todas pagadas'} tone={miss ? 'bad' : 'ok'} bar={paid / rs.length} to="/finanzas" />];
  }) : [])];
  const best = [...leagueLines].sort((a, b) => a.row.pos / a.group.rows.length - b.row.pos / b.group.rows.length)[0];
  const ligaCards = leagueLines.length
    ? [
      <Link key="all" className="kpi" to="/deportivo">
        <span>Liga · {plural(leagueLines.length, 'categoría', 'categorías')}</span>
        <b>{best.row.pos}° de {best.group.rows.length}</b>
        <small className="ok">Mejor: {best.cat.name}</small>
        <ul className="series">{leagueLines.map((l) => <li key={l.cat.id}><span>{l.cat.name}</span><b>{l.row.pos}°/{l.group.rows.length}</b></li>)}</ul>
      </Link>,
      ...leagueLines.map((l) => <LeagueCard key={l.cat.id} l={l} />),
    ]
    : [<Kpi key="liga" label="Liga" value="–" note="Sin tabla de posiciones" to="/deportivo" />];
  const jugC = <Carousel key="jugc" label="Jugadores activos">{jugCards}</Carousel>;
  const feeC = <Carousel key="feec" label="Cuotas del mes">{feeCards}</Carousel>;
  const cj = x?.caja;
  const cajaC = (
    <Carousel key="cajac" label="Caja">{[
      K.caja,
      <Kpi key="pend" label="Por pagar" value={cj ? clp(cj.pending) : '–'} note={cj ? `Después quedan ${clp(cj.after)}` : undefined} tone={cj && cj.after < 0 ? 'bad' : undefined} to="/finanzas/caja" />,
      <Kpi key="atr" label="Gastos atrasados" value={cj ? clp(cj.overdue) : '–'} note={cj?.overdue ? 'Revisa la caja' : 'Nada atrasado'} tone={cj?.overdue ? 'bad' : 'ok'} to="/finanzas/caja" />,
    ]}</Carousel>
  );
  const ligaC = <Carousel key="ligac" label="Liga">{ligaCards}</Carousel>;
  const grid = !admin ? [feeC, K.deudores, K.caja, K.porPagar]
    : !money ? [jugC, K.docs, K.jugados, ligaC]
    : [jugC, feeC, cajaC, ligaC];

  const later = snoozed();
  const shown = tasks.filter((t) => !(later[t.key] && later[t.key] > today));
  const hidden = tasks.length - shown.length;
  const snooze = (t: Task) => {
    const until = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
    setSnooze(t.key, until);
    setTick((n) => n + 1);
    toast(`Te lo recuerdo el ${ddmm(until)}`, { undo: () => { setSnooze(t.key, null); setTick((n) => n + 1); } });
  };
  const QUICK: Partial<Record<Role, [ReactNode, string, string][]>> = {
    admin: [[<PlusIcon />, 'Nuevo jugador', '/jugadores/nuevo'], [<CashIcon />, 'Registrar pago', '#pagar'], [<BallIcon />, 'Nuevo partido', '/deportivo/partidos/nuevo'], [<ReceiptIcon />, 'Nuevo gasto', '/finanzas/caja/gastos/nuevo']],
    secretario: [[<PlusIcon />, 'Nuevo jugador', '/jugadores/nuevo'], [<BallIcon />, 'Nuevo partido', '/deportivo/partidos/nuevo'], [<ChatIcon />, 'Mensaje al DT', next ? `/deportivo/partidos/${next.id}/mensaje` : '/deportivo'], [<DocIcon />, 'Nómina', '/nomina']],
    contador: [[<CashIcon />, 'Registrar pago', '#pagar'], [<ReceiptIcon />, 'Nuevo gasto', '/finanzas/caja/gastos/nuevo'], [<BankIcon />, 'Nuevo ingreso', '/finanzas/caja/ingresos/nuevo'], [<BellIcon />, 'Recordar cuotas', '/finanzas/jugadores?deudores=1']],
  };
  const quick = acts ? QUICK[me.role] : undefined;

  return (
    <section className="inicio">
      <div className="hello">
        <h1>Hola, {me.name.split(' ')[0]}</h1>
        <p>{longDate(today)}</p>
        {me.role === 'directorio' && <span className="badge-ro"><EyeIcon /> Solo lectura</span>}
      </div>
      {d.loading && !x && (
        <>
          {sport && <EsqueletoPartido botones={acts} />}
          <h2 className="sec">El club hoy</h2>
          <EsqueletoKpis />
          <h2 className="sec">Para revisar</h2>
          <EsqueletoPanel lineas={3} titulo={false} texto="Cargando avisos…" />
        </>
      )}
      {x && (
        <>
          {sport && next && <Hero m={next as MatchListItem} today={today} rivalCrest={rivalCrest} actions={acts} />}
          <h2 className="sec">El club hoy</h2>
          <div className="hkpis">{grid}</div>
          <h2 className="sec">Para revisar</h2>
          {shown.length ? (
            <ul className="panel tasks">
              {shown.map((t) => (
                <li key={t.key}>
                  <Link to={t.to} className="task">
                    <span className="ic" aria-hidden="true">{t.icon}</span>
                    <span className="tx"><b>{t.title}</b><span>{t.text}</span></span>
                    <span className="go">{acts ? t.action : 'Ver'}</span>
                  </Link>
                  <button type="button" className="later" aria-label={`Recordar «${t.title}» en 7 días`} title="Recordar en 7 días" onClick={() => snooze(t)}><ClockIcon /></button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="panel"><p className="muted">Todo al día. No hay nada pendiente.</p></div>
          )}
          {hidden > 0 && <p className="muted small later-note">{hidden === 1 ? '1 aviso pospuesto' : `${hidden} avisos pospuestos`} · <button type="button" className="link" onClick={() => { localStorage.removeItem(SNOOZE); setTick((n) => n + 1); }}>Mostrar</button></p>}
          {quick && (
            <>
              <h2 className="sec">Accesos rápidos</h2>
              <nav className="quick" aria-label="Accesos rápidos">
                {quick.map(([i, l, to]) => to === '#pagar'
                  ? <button key={l} type="button" onClick={() => setPaying(true)}><i aria-hidden="true">{i}</i>{l}</button>
                  : <Link key={l} to={to}><i aria-hidden="true">{i}</i>{l}</Link>)}
              </nav>
            </>
          )}
        </>
      )}
      {paying && <QuienPago onClose={() => setPaying(false)} />}
    </section>
  );
}
