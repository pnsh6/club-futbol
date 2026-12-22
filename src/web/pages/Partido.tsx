import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { askMessage, countMarks, dtMessage, matchDayLabel, orderRows, timeLabel, type CallStatus } from '../../shared/matches';
import type { MatchDetail, MatchRow, PlayerListItem } from '../../shared/types';
import { api, errorText } from '../api';
import { CLUB } from '../club';
import FileInput from '../components/FileInput';
import { useAsync } from '../useAsync';
import { RESULT_CLASS, RESULT_LABEL, scoreOf } from './Partidos';
import { useToast } from '../toast';
import { Cargando, Ocupado } from '../components/Cargando';
import { EsqueletoLista, EsqueletoPanel, EsqueletoPartido } from '../components/Esqueleto';

const BUTTONS: { status: CallStatus; label: string }[] = [
  { status: 'va', label: 'Va' },
  { status: 'no_va', label: 'No va' },
  { status: 'por_confirmar', label: 'Por confirmar' },
  { status: 'trabajo', label: 'Trabaja' },
];

const waText = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

function useMatch() {
  const { id = '' } = useParams();
  const d = useAsync(() => api.matches.get(id), [id]);
  return { id, ...d };
}

function MatchHead({ d, children }: { d: MatchDetail; children?: React.ReactNode }) {
  const m = d.match;
  const times = [m.presentationTime && `Presentación ${timeLabel(m.presentationTime)}`, m.kickoffTime && `Partido ${timeLabel(m.kickoffTime)}`, m.field && `🏟️ Cancha N° ${m.field}`].filter(Boolean).join(' · ');
  return (
    <div className="panel match-head">
      <span className="kicker">📆 {matchDayLabel(m.date)} · {m.categoryName}</span>
      <span className="vs">🆚 {m.rival.toUpperCase()}</span>
      {times && <span className="meta">{times}</span>}
      {m.phrase && <span className="phrase">{m.phrase}</span>}
      {children}
    </div>
  );
}

function SupportAdder({ d, onAdded }: { d: MatchDetail; onAdded: () => void }) {
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const [results, setResults] = useState<PlayerListItem[]>([]);
  const [fail, setFail] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    let alive = true;
    const t = setTimeout(() => api.players.list({ q }).then((r) => { if (alive) setResults(r.items); }, () => {}), 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const present = new Set(d.rows.map((r) => r.playerId));
  const add = async (p: PlayerListItem) => {
    setFail(null);
    try { await api.matches.addSupport(d.match.id, p.id, note.trim() || null); setQ(''); setNote(''); onAdded(); } catch (e: any) { setFail(errorText(e?.code ?? 'error')); }
  };
  return (
    <div className="support-add">
      <div className="grid2">
        <label>Buscar jugador<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o apodo" /></label>
        <label>Nota<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: Por si faltan" maxLength={80} /></label>
      </div>
      {results.filter((p) => !present.has(p.id) && p.status !== 'baja').slice(0, 6).map((p) => (
        <button key={p.id} type="button" className="btn" onClick={() => add(p)}>＋ {p.shortName}{p.categories[0] ? ` · ${p.categories[0].name}` : ''}</button>
      ))}
      {fail && <p className="error" role="alert">{fail}</p>}
    </div>
  );
}

function CallList({ rows, matchId, onChange, removable }: { rows: MatchRow[]; matchId: string; onChange: (pid: string, s: CallStatus) => void; removable?: (pid: string) => void }) {
  return (
    <ul className="plain roster">
      {orderRows(rows).map((r, i) => (
        <li key={r.playerId}>
          <span className="n">{i + 1}.</span>
          <span className="who">
            <strong>{r.name}</strong>
            {r.goalkeeper && <span className="chip gk">🥅 Arquero</span>}
            {r.owes && <span className="chip money">💰 Debe cuotas</span>}
            {r.kind === 'apoyo' && <small className="muted">{r.categoryName}{r.note ? ` · ${r.note}` : ''}</small>}
            {removable && <button type="button" className="link danger" onClick={() => removable(r.playerId)} aria-label={`Quitar a ${r.name}`}>Quitar</button>}
          </span>
          {r.injured ? (
            <div className="st"><span className="auto">♿ Lesionado · viene de la ficha</span></div>
          ) : r.suspended ? (
            <div className="st"><span className="auto susp">🟥 Suspendido</span></div>
          ) : r.blocked ? (
            <div className="st"><span className="auto susp">🚫 No habilitado · deuda anterior vencida</span></div>
          ) : (
            <div className="st" role="group" aria-label={`Estado de ${r.name}`}>
              {BUTTONS.map((b) => (
                <button key={b.status} type="button" aria-pressed={r.status === b.status} onClick={() => onChange(r.playerId, b.status)} data-match={matchId}><i className={`dot ${b.status}`} aria-hidden="true" />{b.label}</button>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Convocatoria({ d, reload }: { d: MatchDetail; reload: () => void }) {
  const [rows, setRows] = useState(d.rows);
  const [fail, setFail] = useState<string | null>(null);
  useEffect(() => setRows(d.rows), [d]);
  const c = countMarks(rows);
  const setStatus = async (pid: string, status: CallStatus) => {
    const prev = rows;
    setRows((rs) => rs.map((r) => (r.playerId === pid ? { ...r, status } : r)));
    try { await api.matches.setCall(d.match.id, pid, { status }); setFail(null); } catch { setRows(prev); setFail('No se pudo guardar el cambio. Revisa tu conexión.'); }
  };
  const removeSupport = async (pid: string) => { await api.matches.removePlayer(d.match.id, pid); reload(); };
  const squad = rows.filter((r) => r.kind === 'plantel');
  const support = rows.filter((r) => r.kind === 'apoyo');
  const message = dtMessage(d.match, rows);
  return (
    <section className="partido">
      <MatchHead d={d}>
        <div className="counts">
          <div><b>{c.va}</b><span><i className="dot va" aria-hidden="true" />Van</span></div>
          <div><b>{c.no_va}</b><span><i className="dot no_va" aria-hidden="true" />No van</span></div>
          <div><b>{c.por_confirmar}</b><span><i className="dot por_confirmar" aria-hidden="true" />Faltan</span></div>
          <div><b>{c.fuera}</b><span><i className="dot fuera" aria-hidden="true" />Fuera</span></div>
        </div>
        <Link data-w className="link" to={`/deportivo/partidos/${d.match.id}/editar`}>Editar datos del partido</Link>
      </MatchHead>
      {fail && <p className="error" role="alert">{fail}</p>}
      <div className="panel">
        <h2 style={{ margin: 0 }}>Jugadores {d.match.categoryName}</h2>
        <p className="muted small" style={{ margin: 0 }}>Toca el estado a medida que confirman por WhatsApp. ♿, 🟥 y 💰 salen solos de la ficha, las tarjetas y Finanzas.</p>
        {squad.length ? <CallList rows={squad} matchId={d.match.id} onChange={setStatus} /> : <p className="muted">No hay jugadores inscritos en esta categoría.</p>}
      </div>
      <div className="panel">
        <h2 style={{ margin: 0 }}>Apoyo de otras categorías</h2>
        {support.length > 0 && <CallList rows={support} matchId={d.match.id} onChange={setStatus} removable={removeSupport} />}
        <SupportAdder d={d} onAdded={reload} />
      </div>
      <div className="panel">
        <Link data-w className="btn" to={`/deportivo/partidos/${d.match.id}/planilla`}>📋 Cargar planilla (después del partido)</Link>
      </div>
      <div className="bar">
        <Link className="btn" to={`/deportivo/partidos/${d.match.id}/mensaje`}>Ver mensaje</Link>
        <a className="btn" href={waText(message)} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
      <div className="bar">
        <a data-w className="btn wide" href={waText(askMessage(d.match, CLUB.short, `${window.location.origin}/club`))} target="_blank" rel="noreferrer">Pedir confirmación al plantel</a>
      </div>
    </section>
  );
}

function summaryText(d: MatchDetail): string {
  const m = d.match;
  const s = scoreOf(m);
  const scorers = d.rows.filter((r) => r.goals > 0).map((r) => (r.goals > 1 ? `${r.name} x${r.goals}` : r.name));
  return [
    `📆${matchDayLabel(m.date)} · ${m.categoryName}`,
    `🆚 ${m.rival.toUpperCase()}`,
    s ? `${CLUB.name} ${s.text} ${m.rival}` : null,
    scorers.length ? `⚽ ${scorers.join(', ')}` : null,
  ].filter(Boolean).join('\n');
}

function Resumen({ d }: { d: MatchDetail }) {
  const m = d.match;
  const s = scoreOf(m);
  const att = orderRows(d.rows.filter((r) => r.attended)) as MatchRow[];
  const scorers = d.rows.filter((r) => r.goals > 0).sort((a, b) => b.goals - a.goals);
  const cards = d.rows.filter((r) => r.yellow > 0 || r.red);
  return (
    <section className="partido">
      <div className="panel match-head">
        <span className="kicker">{[matchDayLabel(m.date), m.categoryName, m.field && `Cancha N° ${m.field}`].filter(Boolean).join(' · ')}</span>
        <div className="scoreboard">
          <div className="team"><img src={CLUB.logo} alt="" /><strong>{CLUB.name.replace(/^CD\s+/, '')}</strong></div>
          <div className="score">{s ? s.text : '– : –'}</div>
          <div className="team"><span className="crest placeholder">{m.rival.slice(0, 2).toUpperCase()}</span><strong>{m.rival}</strong></div>
        </div>
        {s && <span className={`chip ${RESULT_CLASS[s.result]}`}>{RESULT_LABEL[s.result]}</span>}
      </div>
      {scorers.length > 0 && (
        <div className="panel">
          <h2 style={{ margin: 0 }}>⚽ Goles</h2>
          <ul className="plain events">{scorers.map((r) => <li key={r.playerId}><strong>{r.name}</strong><span>{'⚽'.repeat(r.goals)}</span></li>)}</ul>
        </div>
      )}
      {cards.length > 0 && (
        <div className="panel">
          <h2 style={{ margin: 0 }}>Tarjetas</h2>
          <ul className="plain events">
            {cards.map((r) => (
              <li key={r.playerId}>
                <span>
                  <strong>{r.name}</strong>{' '}
                  {r.red
                    ? <span className="chip money">{r.redGames ? `Suspendido ${r.redGames} ${r.redGames === 1 ? 'partido' : 'partidos'}` : 'Esperando fallo de la liga'}</span>
                    : r.yellowsAfter === 0
                    ? <span className="chip money">3ª amarilla · suspendido próximo partido</span>
                    : <small className="muted">· {r.yellowsAfter}ª amarilla del año</small>}
                </span>
                <span>{'🟨'.repeat(r.yellow)}{r.red ? '🟥' : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="panel">
        <h2 style={{ margin: 0 }}>Asistencia · {att.length} jugadores</h2>
        <div className="chips">{att.map((r) => <span key={r.playerId} className="chip">{r.name}{r.kind === 'apoyo' ? ' (apoyo)' : ''}</span>)}</div>
      </div>
      {d.photos.length > 0 && (
        <div className="panel">
          <a className="sheet-thumb" href={d.photos[0].url} target="_blank" rel="noreferrer">
            <img src={d.photos[0].url} alt="Planilla del partido" />
            <span><strong>Planilla</strong><br /><span className="muted small">{d.photos.length === 1 ? '1 foto' : `${d.photos.length} fotos`} · toca para verla</span></span>
          </a>
        </div>
      )}
      <div className="bar">
        <Link data-w className="btn" to={`/deportivo/partidos/${m.id}/planilla`}>Editar planilla</Link>
        <a className="btn" href={waText(summaryText(d))} target="_blank" rel="noreferrer">Compartir resumen</a>
      </div>
    </section>
  );
}

/** Partido: convocatoria si no se ha jugado; resumen si ya tiene planilla. */
export default function Partido() {
  const { data, error, reload } = useMatch();
  if (error) return <p className="error" role="alert">No se pudo cargar el partido.</p>;
  if (!data) return <><EsqueletoPartido /><EsqueletoLista /></>;
  return data.match.played ? <Resumen d={data} /> : <Convocatoria d={data} reload={reload} />;
}

export function MensajePartido() {
  const { data, error } = useMatch();
  const [copied, setCopied] = useState(false);
  if (error) return <p className="error" role="alert">No se pudo cargar el partido.</p>;
  if (!data) return <EsqueletoPanel lineas={8} texto="Cargando mensaje…" />;
  const text = dtMessage(data.match, data.rows);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } };
  return (
    <section>
      <div className="panel">
        <h2 style={{ margin: 0 }}>Mensaje para el DT</h2>
        <p className="muted small" style={{ margin: 0 }}>Se arma solo con la lista. Puedes copiarlo o abrirlo directo en WhatsApp.</p>
        <pre className="msg">{text}</pre>
        {copied && <p className="muted small" role="status">Copiado ✓</p>}
      </div>
      <div className="bar">
        <button type="button" className="btn" onClick={copy}>Copiar</button>
        <a className="btn" href={waText(text)} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
      </div>
    </section>
  );
}

type SheetLine = { playerId: string; name: string; kind: 'plantel' | 'apoyo'; attended: boolean; goals: number; yellow: number; red: boolean; redGames: string };

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <span className="stepper" aria-label={label}>
      <button type="button" aria-label={`Menos ${label}`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <span>{label.split(' ')[0]} {value}</span>
      <button type="button" aria-label={`Más ${label}`} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </span>
  );
}

export function PlanillaPartido() {
  const toast = useToast();
  const { id, data, error, reload } = useMatch();
  const nav = useNavigate();
  const [lines, setLines] = useState<SheetLine[] | null>(null);
  const [gf, setGf] = useState('');
  const [ga, setGa] = useState('');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PlayerListItem[]>([]);

  useEffect(() => {
    if (!data || lines) return;
    const played = data.match.played;
    setLines(orderRows(data.rows).map((r) => {
      const row = r as MatchRow;
      return {
        playerId: row.playerId, name: row.name, kind: row.kind,
        attended: played ? row.attended : row.status === 'va' && !row.injured && !row.suspended && !row.blocked,
        goals: row.goals, yellow: row.yellow, red: row.red, redGames: row.redGames ? String(row.redGames) : '',
      };
    }));
    setGf(data.match.goalsFor === null ? '' : String(data.match.goalsFor));
    setGa(data.match.goalsAgainst === null ? '' : String(data.match.goalsAgainst));
  }, [data, lines]);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    let alive = true;
    const t = setTimeout(() => api.players.list({ q }).then((r) => { if (alive) setResults(r.items); }, () => {}), 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  const count = useMemo(() => (lines ?? []).filter((l) => l.attended).length, [lines]);
  if (error) return <p className="error" role="alert">No se pudo cargar el partido.</p>;
  if (!data || !lines) return <EsqueletoLista texto="Cargando planilla…" />;

  const upd = (pid: string, patch: Partial<SheetLine>) => setLines((ls) => ls!.map((l) => (l.playerId === pid ? { ...l, ...patch } : l)));
  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFail(null);
    try { await api.matches.uploadPhoto(id, file); reload(); } catch (err: any) { setFail(errorText(err?.code ?? 'error')); }
  };
  const removePhoto = async (pid: string) => { await api.matches.removePhoto(pid); reload(); };
  const num = (s: string) => (s.trim() === '' ? null : Math.max(0, Math.min(99, Number(s) || 0)));
  const save = async () => {
    setBusy(true); setFail(null);
    try {
      await api.matches.saveSheet(id, {
        goalsFor: num(gf), goalsAgainst: num(ga),
        players: lines.filter((l) => l.attended).map((l) => ({ playerId: l.playerId, goals: l.goals, yellow: l.yellow, red: l.red, redGames: l.red && l.redGames ? Number(l.redGames) : null })),
      });
      toast('Planilla guardada');
      nav(`/deportivo/partidos/${id}`, { replace: true });
    } catch (err: any) { setFail(errorText(err?.code ?? 'error')); setBusy(false); }
  };
  const present = new Set(lines.map((l) => l.playerId));

  return (
    <section className="planilla">
      <div className="panel match-head">
        <span className="kicker">{matchDayLabel(data.match.date)} · {data.match.categoryName}</span>
        <span className="vs" style={{ fontSize: 'var(--t-xl)' }}>🆚 {data.match.rival.toUpperCase()}</span>
        <div className="score-input">
          <label><span className="sr-only">Goles del club</span><input aria-label="Goles del club" type="number" min={0} max={99} inputMode="numeric" value={gf} onChange={(e) => setGf(e.target.value)} /></label>
          <span>–</span>
          <label><span className="sr-only">Goles del rival</span><input aria-label="Goles del rival" type="number" min={0} max={99} inputMode="numeric" value={ga} onChange={(e) => setGa(e.target.value)} /></label>
        </div>
      </div>

      <div className="panel">
        <h2 style={{ margin: 0 }}>📋 Planilla del partido</h2>
        <p className="muted small" style={{ margin: 0 }}>Saca una foto de la planilla al terminar y súbela aquí. Puedes subir más de una.</p>
        {data.photos.length > 0 && (
          <div className="photos">
            {data.photos.map((p) => (
              <figure key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt="Foto de la planilla" /></a>
                <button data-w type="button" className="link danger" onClick={() => removePhoto(p.id)}>Quitar</button>
              </figure>
            ))}
          </div>
        )}
        <span data-w><FileInput label="Foto de la planilla" accept="image/*" onChange={upload} text="📷 Sacar foto o subir" /></span>
      </div>

      <div className="panel">
        <h2 style={{ margin: 0 }}>✅ Asistencia según planilla · {count}</h2>
        <p className="muted small" style={{ margin: 0 }}>Marca a quienes jugaron, mirando la foto. Esto suma a la asistencia de cada jugador.</p>
        <ul className="plain att">
          {lines.map((l) => (
            <li key={l.playerId}>
              <label className="check"><input type="checkbox" checked={l.attended} onChange={(e) => upd(l.playerId, { attended: e.target.checked })} aria-label={l.name} /> {l.name}{l.kind === 'apoyo' ? <small className="muted"> · apoyo</small> : null}</label>
              <span />
              {l.attended && (
                <span className="stats">
                  <Stepper label={`⚽ goles de ${l.name}`} value={l.goals} max={20} onChange={(n) => upd(l.playerId, { goals: n })} />
                  <Stepper label={`🟨 amarillas de ${l.name}`} value={l.yellow} max={2} onChange={(n) => upd(l.playerId, { yellow: n })} />
                  <label className="check small"><input type="checkbox" checked={l.red} onChange={(e) => upd(l.playerId, { red: e.target.checked })} /> 🟥</label>
                  {l.red && <label className="small">Fechas<input type="number" min={1} inputMode="numeric" value={l.redGames} placeholder="Liga decide" onChange={(e) => upd(l.playerId, { redGames: e.target.value })} style={{ width: '7em' }} /></label>}
                </span>
              )}
            </li>
          ))}
        </ul>
        <label>Agregar jugador que no estaba en la lista<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre" /></label>
        {results.filter((p) => !present.has(p.id) && p.status !== 'baja').slice(0, 6).map((p) => (
          <button key={p.id} type="button" className="btn" onClick={() => { setLines((ls) => [...ls!, { playerId: p.id, name: p.shortName, kind: 'apoyo', attended: true, goals: 0, yellow: 0, red: false, redGames: '' }]); setQ(''); }}>＋ {p.shortName}</button>
        ))}
        {fail && <p className="error" role="alert">{fail}</p>}
      </div>
      <div className="bar">
        <button type="button" className="btn" onClick={() => nav(-1)}>Cancelar</button>
        <button type="button" className="btn" onClick={save} disabled={busy}><Ocupado si={busy} texto="Guardando…">Guardar</Ocupado></button>
      </div>
    </section>
  );
}
