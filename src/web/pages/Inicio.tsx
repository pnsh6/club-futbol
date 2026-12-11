import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { canUse, type Role } from '../../shared/access';
import { crestFor, teamKey } from '../../shared/league';
import { todayInChile } from '../../shared/dates';
import type { MatchListItem } from '../../shared/types';
import { api } from '../api';
import { useMe } from '../auth';
import { clp } from '../labels';
import { useAsync } from '../useAsync';
import { Hero } from './Partidos';

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "Viernes 11 de diciembre". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} de ${MONTHS[m - 1]}`;
}
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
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

type Task = { key: string; icon: string; title: string; text: string; to: string; action: string };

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

export default function Inicio() {
  const me = useMe();
  const today = todayInChile();
  const parts = homeParts(me.role);
  const { sport, money, admin, users, acts } = parts;

  const d = useAsync(async () => {
    const [players, matches, seasons, caja, userList] = await Promise.all([
      ok(api.players.list({ status: 'todos' })),
      sport ? ok(api.matches.list()) : null,
      money ? ok(api.seasons.list()) : null,
      money ? ok(api.caja.summary()) : null,
      users ? ok(api.users.list()) : null,
    ]);
    const season = seasons?.items.find((s) => s.isCurrent) ?? null;
    const month = Number(today.slice(5, 7));
    const fees = season ? await ok(api.fees.month(season.id, month)) : null;
    const items = matches?.items ?? [];
    const next = items.filter((m) => !m.played && m.date >= today).sort((a, b) => (a.date + (a.kickoffTime ?? '')).localeCompare(b.date + (b.kickoffTime ?? '')))[0] ?? null;
    const leagueCat = next?.categoryId ?? items[0]?.categoryId ?? null;
    const league = leagueCat ? await ok(api.league(leagueCat)) : null;
    return { players: players?.items ?? null, matches: items, next, league, leagueCat, fees, caja, userList, month };
  }, [me.id]);

  const x = d.data;
  const list = x?.players ?? [];
  const current = list.filter((p) => p.status !== 'baja');
  const injured = current.filter((p) => p.status === 'lesionado').length;
  const debtors = list.filter((p) => p.fee.status === 'atrasado');
  const debt = debtors.reduce((a, p) => a + (p.fee.amountDue ?? 0), 0);
  const docs = current.filter((p) => p.docsAlert);
  const noSheet = (x?.matches ?? []).filter((m) => !m.played && m.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const played = (x?.matches ?? []).filter((m) => m.played);

  // Liga: lugar en la tabla de la categoría del próximo partido.
  const lg = x?.league && x.league.configured ? x.league : null;
  const us = lg?.team ? teamKey(lg.team) : '';
  const group = lg?.groups.find((g) => g.rows.some((r) => teamKey(r.team) === us));
  const row = group?.rows.find((r) => teamKey(r.team) === us);
  const rend = row && row.pj ? Math.round((row.pts / (row.pj * 3)) * 100) : null;
  const leagueCatName = x?.matches.find((m) => m.categoryId === x.leagueCat)?.categoryName;
  const rivalCrest = x?.next && lg ? crestFor(lg.crests, x.next.rival) : null;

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
    tasks.push({ key: 'conf', icon: '📲', title: 'Confirmaciones del partido', text: `${plural(next.counts.por_confirmar, 'jugador sin responder', 'jugadores sin responder')} · ${next.rival} ${ddmm(next.date)}`, to: `/deportivo/partidos/${next.id}`, action: 'Revisar' });
  if (admin && docs.length)
    tasks.push({ key: 'docs', icon: '📄', title: 'Documentos vencidos o por vencer', text: `${docs[0].shortName}${docs.length > 1 ? ` y ${plural(docs.length - 1, 'más', 'más')}` : ''}`, to: '/plantel?docs=alerta', action: 'Revisar' });
  if (sport && noSheet.length)
    tasks.push({ key: 'planilla', icon: '🧾', title: noSheet.length === 1 ? 'Planilla sin subir' : `${noSheet.length} planillas sin subir`, text: `vs ${noSheet[0].rival} · ${ddmm(noSheet[0].date)}`, to: `/deportivo/partidos/${noSheet[0].id}${me.role === 'directorio' ? '' : '/planilla'}`, action: 'Subir' });
  if (money && debtors.length)
    tasks.push({ key: 'cuotas', icon: '💰', title: 'Cuotas atrasadas', text: `${plural(debtors.length, 'jugador debe', 'jugadores deben')} · ${clp(debt)}`, to: '/finanzas/jugadores?deudores=1', action: 'Recordar' });
  if (money && dueSoon.length) {
    const u = dueSoon[0];
    tasks.push({ key: 'gasto', icon: '🏦', title: u.overdue ? (dueSoon.length > 1 ? 'Gastos atrasados' : 'Gasto atrasado') : 'Gasto por pagar', text: `${u.description}${u.of ? ` · cuota ${u.seq} de ${u.of}` : ''} · ${clp(u.amount)} · ${u.overdue ? 'venció' : 'vence'} ${ddmm(u.dueOn)}${dueSoon.length > 1 ? ` · y ${dueSoon.length - 1} más` : ''}`, to: `/finanzas/caja/gastos/${u.expenseId}`, action: 'Pagar' });
  }
  const access = x?.userList?.players;
  if (users && access && access.total > access.withAccess)
    tasks.push({ key: 'acceso', icon: '🔑', title: 'Sin acceso a la app', text: `${plural(access.total - access.withAccess, 'jugador aún no recibe', 'jugadores aún no reciben')} su código`, to: '/usuarios/jugadores', action: 'Enviar' });

  const K = {
    jug: <Kpi key="jug" label="Jugadores activos" value={current.length} note={injured ? plural(injured, 'lesionado', 'lesionados') : 'Nadie lesionado'} tone={injured ? 'warn' : 'ok'} to="/plantel" />,
    cuotas: feeRows.length
      ? <Kpi key="cuotas" label={`Cuotas de ${MONTHS[(x?.month ?? 1) - 1]}`} value={`${feePaid} de ${feeRows.length}`} note={feeMissing ? `Faltan ${clp(feeMissing)}` : 'Todas pagadas'} tone={feeMissing ? 'bad' : 'ok'} bar={feePaid / feeRows.length} to="/finanzas" />
      : <Kpi key="cuotas" label="Cuotas" value="–" note="Sin cuota este mes" to="/finanzas" />,
    caja: <Kpi key="caja" label="Disponible en caja" value={x?.caja ? clp(x.caja.available) : '–'} note={x?.caja ? `Por pagar ${clp(x.caja.pending)}` : undefined} to="/finanzas/caja" />,
    liga: <Kpi key="liga" label={`Liga${leagueCatName ? ` · ${leagueCatName}` : ''}`} value={row && group ? `${row.pos}° de ${group.rows.length}` : '–'} note={rend !== null ? `Rendimiento ${rend}%` : 'Sin tabla'} tone={rend !== null ? 'ok' : undefined} to="/deportivo" />,
    deudores: <Kpi key="deudores" label="Con cuotas atrasadas" value={debtors.length} note={debt ? `Deben ${clp(debt)}` : 'Nadie debe'} tone={debt ? 'bad' : 'ok'} to="/finanzas/jugadores?deudores=1" />,
    porPagar: <Kpi key="porPagar" label="Gastos por pagar" value={x?.caja ? clp(x.caja.pending) : '–'} note={x?.caja?.overdue ? `Atrasado ${clp(x.caja.overdue)}` : 'Nada atrasado'} tone={x?.caja?.overdue ? 'bad' : 'ok'} to="/finanzas/caja" />,
    docs: <Kpi key="docs" label="Documentos" value={docs.length} note={docs.length ? 'vencidos o por vencer' : 'Todo vigente'} tone={docs.length ? 'bad' : 'ok'} to="/plantel?docs=alerta" />,
    jugados: <Kpi key="jugados" label="Partidos jugados" value={played.length} note={`${played.filter((m) => (m.goalsFor ?? 0) > (m.goalsAgainst ?? 0)).length} G · ${played.filter((m) => m.goalsFor !== null && m.goalsFor === m.goalsAgainst).length} E · ${played.filter((m) => (m.goalsFor ?? 0) < (m.goalsAgainst ?? 0)).length} P`} to="/deportivo" />,
  };
  const kpis = !admin ? [K.cuotas, K.caja, K.deudores, K.porPagar] : !money ? [K.jug, K.liga, K.docs, K.jugados] : [K.jug, K.cuotas, K.caja, K.liga];

  const QUICK: Partial<Record<Role, [string, string, string][]>> = {
    admin: [['＋', 'Nuevo jugador', '/jugadores/nuevo'], ['$', 'Registrar pago', '/finanzas/jugadores'], ['⚽', 'Nuevo partido', '/deportivo/partidos/nuevo'], ['🧾', 'Nuevo gasto', '/finanzas/caja/gastos/nuevo']],
    secretario: [['＋', 'Nuevo jugador', '/jugadores/nuevo'], ['⚽', 'Nuevo partido', '/deportivo/partidos/nuevo'], ['💬', 'Mensaje al DT', next ? `/deportivo/partidos/${next.id}/mensaje` : '/deportivo'], ['📋', 'Nómina', '/nomina']],
    contador: [['$', 'Registrar pago', '/finanzas/jugadores'], ['🧾', 'Nuevo gasto', '/finanzas/caja/gastos/nuevo'], ['↘', 'Nuevo ingreso', '/finanzas/caja/ingresos/nuevo'], ['🔔', 'Recordar cuotas', '/finanzas/jugadores?deudores=1']],
  };
  const quick = acts ? QUICK[me.role] : undefined;

  return (
    <section className="inicio">
      <div className="hello">
        <h1>Hola, {me.name.split(' ')[0]}</h1>
        <p>{longDate(today)}</p>
        {me.role === 'directorio' && <span className="badge-ro">👁 Solo lectura</span>}
      </div>
      {d.loading && !x && <p className="muted">Cargando…</p>}
      {x && (
        <>
          {sport && next && <Hero m={next as MatchListItem} today={today} rivalCrest={rivalCrest} actions={acts} />}
          <h2 className="sec">El club hoy</h2>
          <div className="hkpis">{kpis}</div>
          <h2 className="sec">Para revisar</h2>
          {tasks.length ? (
            <ul className="panel tasks">
              {tasks.map((t) => (
                <li key={t.key}>
                  <Link to={t.to} className="task">
                    <span className="ic" aria-hidden="true">{t.icon}</span>
                    <span className="tx"><b>{t.title}</b><span>{t.text}</span></span>
                    <span className="go">{acts ? t.action : 'Ver'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="panel"><p className="muted">Todo al día. No hay nada pendiente. 🎉</p></div>
          )}
          {quick && (
            <>
              <h2 className="sec">Accesos rápidos</h2>
              <nav className="quick" aria-label="Accesos rápidos">
                {quick.map(([i, l, to]) => <Link key={l} to={to}><i aria-hidden="true">{i}</i>{l}</Link>)}
              </nav>
            </>
          )}
        </>
      )}
    </section>
  );
}
