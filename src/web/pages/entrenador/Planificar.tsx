import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { MAX_LINES, MAX_PER_LINE, PRESETS, TEAM_SIZE, formationName, linesLabel, linesTotal, planMessage, resizeSlots, slotPositions, validLines, type Lines } from '../../../shared/formations';
import { GROUP_LABEL, positionGroup } from '../../../shared/matches';
import type { MatchRow } from '../../../shared/types';
import { api } from '../../api';
import { dayDate } from '../../labels';
import { useAsync } from '../../useAsync';
import { BalonGira } from '../../components/Cargando';
import { EsqueletoPagina } from '../../components/Esqueleto';

const DEFAULT: Lines = [1, 4, 4, 2];
const canPlay = (r: MatchRow) => !r.injured && !r.suspended && !r.blocked && (r.status === 'va' || r.status === 'por_confirmar');
const LINE_NAME = (i: number, n: number) => (i === 0 ? 'Arquero' : i === 1 ? 'Defensa' : i === n - 1 ? 'Delantera' : `Línea ${i + 1}`);

/** Planificar partido: formación, once en la cancha, banca (confirmados sin ubicar) y estrategia. */
export default function Planificar() {
  const { id = '' } = useParams();
  const detail = useAsync(() => api.matches.get(id), [id]);
  const saved = useAsync(() => api.coach.plan(id), [id]);
  const forms = useAsync(() => api.coach.formations(), []);
  const [lines, setLines] = useState<Lines | null>(null);
  const [slots, setSlots] = useState<(string | null)[]>([]);
  const [notes, setNotes] = useState('');
  const [custom, setCustom] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [state, setState] = useState<'' | 'guardando' | 'guardado' | 'error'>('');
  const dirty = useRef(false);

  useEffect(() => {
    if (lines || saved.loading) return;
    const p = saved.data?.plan;
    const l = p?.lines ?? DEFAULT;
    setLines(l);
    setSlots(p ? resizeSlots(p.slots, linesTotal(l)).slots : Array(linesTotal(l)).fill(null));
    setNotes(p?.notes ?? '');
    setCustom(Boolean(p && !PRESETS.some((x) => linesLabel(x.lines) === linesLabel(p.lines))));
  }, [saved.loading, saved.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty.current || !lines || !validLines(lines)) return;
    setState('guardando');
    const t = setTimeout(() => {
      api.coach.savePlan(id, { lines, slots, notes: notes.trim() || null }).then(() => setState('guardado'), () => setState('error'));
    }, 700);
    return () => clearTimeout(t);
  }, [lines, slots, notes, id]);

  const d = detail.data;
  if (detail.error) return <section><p className="error" role="alert">No se pudo cargar el partido.</p></section>;
  if (!d || !lines) return <EsqueletoPagina texto="Cargando partido…" />;
  const rows = d.rows;
  const byId = new Map(rows.map((r) => [r.playerId, r]));
  const nameOf = (pid: string) => byId.get(pid)?.name ?? '?';
  const placed = new Set(slots.filter(Boolean) as string[]);
  const bench = rows.filter((r) => canPlay(r) && r.status === 'va' && !placed.has(r.playerId)).map((r) => r.playerId);
  const pending = rows.filter((r) => canPlay(r) && r.status === 'por_confirmar' && !placed.has(r.playerId));
  const empty = slots.filter((x) => !x).length;
  const total = linesTotal(lines);
  const valid = validLines(lines);
  const pos = slotPositions(lines);

  const change = (fn: () => void) => { dirty.current = true; fn(); };
  const setFormation = (l: Lines) => change(() => { setLines(l); setSlots((s) => resizeSlots(s, linesTotal(l)).slots); });
  const setLine = (i: number, n: number) => { const l = [...lines]; l[i] = n; setFormation(l); };
  const place = (slot: number, pid: string | null) => change(() => {
    setSlots((s) => s.map((x, i) => (i === slot ? pid : x === pid && pid ? null : x)));
    setPick(null);
  });
  const savedForms = (forms.data?.items ?? []).filter((f) => !PRESETS.some((p) => linesLabel(p.lines) === linesLabel(f.lines)));
  const isCurrent = (l: Lines) => linesLabel(l) === linesLabel(lines);
  const msg = planMessage({ rival: d.match.rival, date: d.match.date, lines, slots, bench, nameOf });
  const candidates = rows.filter(canPlay).sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'es') : a.status === 'va' ? -1 : 1));

  return (
    <section className="partidos coach plan">
      
      <div className="qv-head">
        <div><h1>Planificar vs {d.match.rival}</h1><span className="muted">{dayDate(d.match.date)} · {rows.filter((r) => canPlay(r) && r.status === 'va').length} confirmados</span></div>
        <span className="muted small" role="status">{state === 'guardando' ? <><BalonGira />Guardando…</> : state === 'guardado' ? 'Guardado' : state === 'error' ? 'No se pudo guardar' : ''}</span>
      </div>

      <h2 className="sec">Formación · {formationName(lines)}</h2>
      <div className="panel">
        <div className="seg2 wrap" role="group" aria-label="Formación">
          {PRESETS.map((p) => <button key={p.name} type="button" className={!custom && isCurrent(p.lines) ? 'on' : ''} aria-pressed={!custom && isCurrent(p.lines)} onClick={() => { setCustom(false); setFormation(p.lines); }}>{p.name}</button>)}
          {savedForms.map((f) => <button key={f.id} type="button" className={!custom && isCurrent(f.lines) ? 'on' : ''} aria-pressed={!custom && isCurrent(f.lines)} onClick={() => { setCustom(false); setFormation(f.lines); }}>{linesLabel(f.lines)}</button>)}
          <button type="button" className={custom ? 'on' : ''} aria-pressed={custom} onClick={() => setCustom(true)}>Personalizada</button>
        </div>
        {custom && (
          <div className="lines-ed">
            {[...lines.keys()].reverse().map((i) => (
              <div key={i} className="le">
                <span>{LINE_NAME(i, lines.length)}</span>
                {i === 0 ? <b className="n">1</b> : (
                  <span className="stepper">
                    <button type="button" aria-label={`Quitar uno en ${LINE_NAME(i, lines.length)}`} disabled={lines[i] <= 1} onClick={() => setLine(i, lines[i] - 1)}>−</button>
                    <b className="n">{lines[i]}</b>
                    <button type="button" aria-label={`Agregar uno en ${LINE_NAME(i, lines.length)}`} disabled={lines[i] >= MAX_PER_LINE || total >= TEAM_SIZE} onClick={() => setLine(i, lines[i] + 1)}>+</button>
                  </span>
                )}
              </div>
            ))}
            <div className="le-acts">
              <button type="button" className="btn" disabled={lines.length >= MAX_LINES || total >= TEAM_SIZE} onClick={() => setFormation([...lines, 1])}>Agregar línea</button>
              <button type="button" className="btn" disabled={lines.length <= 2} onClick={() => setFormation(lines.slice(0, -1))}>Quitar línea</button>
            </div>
            <p className={`small ${total === TEAM_SIZE ? 'muted' : 'warn'}`}>{linesLabel(lines)} · {total} de {TEAM_SIZE} jugadores{total < TEAM_SIZE ? ` · faltan ${TEAM_SIZE - total}` : ''}</p>
            {valid && !PRESETS.concat(savedForms.map((f) => ({ name: '', lines: f.lines }))).some((p) => isCurrent(p.lines)) && (
              <button type="button" className="btn" onClick={() => api.coach.addFormation(lines).then(() => { forms.reload(); setCustom(false); })}>Guardar formación {linesLabel(lines)}</button>
            )}
          </div>
        )}
      </div>

      <h2 className="sec">Once titular · {total - empty} de {total}</h2>
      <div className="pitch" role="group" aria-label="Cancha">
        <i className="pl-mid" /><i className="pl-box top" /><i className="pl-box bot" />
        {pos.map((p, i) => {
          const pid = slots[i];
          const r = pid ? byId.get(pid) : null;
          const bad = r && !canPlay(r);
          return (
            <button key={i} type="button" className={`slot${pid ? ' on' : ''}${bad ? ' bad' : ''}${r?.status === 'por_confirmar' ? ' pc' : ''}${pick === i ? ' sel' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}
              aria-label={pid ? `Puesto ${i + 1}: ${nameOf(pid)}` : `Puesto ${i + 1} vacío`} onClick={() => setPick(pick === i ? null : i)}>
              <span className="dot">{r ? r.name.replace(/^\w\.\s*/, '').slice(0, 2).toUpperCase() : '+'}</span>
              <span className="lbl">{r ? r.name : ''}</span>
            </button>
          );
        })}
      </div>
      {empty > 0 && <p className="muted small">{empty === 1 ? 'Falta 1 puesto' : `Faltan ${empty} puestos`} por llenar. Toca un círculo para elegir jugador.</p>}
      {slots.some((pid) => pid && byId.get(pid) && !canPlay(byId.get(pid)!)) && <p className="warn small">Hay jugadores en la cancha que ya no pueden ir (marcados en rojo).</p>}

      {pick !== null && (
        <div className="panel picker" role="dialog" aria-label="Elegir jugador">
          <div className="picker-h"><strong>Puesto {pick + 1}</strong>{slots[pick] && <button type="button" className="link" onClick={() => place(pick, null)}>Dejar vacío</button>}<button type="button" className="link" onClick={() => setPick(null)}>Cerrar</button></div>
          <ul className="plain">
            {candidates.map((r) => (
              <li key={r.playerId}><button type="button" className="pick-row" onClick={() => place(pick, r.playerId)}>
                <span className="nm">{r.name}</span><em>{GROUP_LABEL[positionGroup(r.position, r.positionName)]}</em>
                <span>{r.status === 'va' ? '✅' : '🔜'}{placed.has(r.playerId) ? ' · en cancha' : ''}</span>
              </button></li>
            ))}
            {candidates.length === 0 && <li className="muted">Nadie confirmado todavía.</li>}
          </ul>
        </div>
      )}

      <h2 className="sec">Banca · {bench.length}</h2>
      <div className="panel">
        {bench.length === 0 ? <p className="muted small">Los confirmados que no estén en la cancha quedan en la banca.</p> : <p>{bench.map(nameOf).join(', ')}</p>}
        {pending.length > 0 && <p className="muted small">Por confirmar: {pending.map((r) => r.name).join(', ')}</p>}
      </div>

      <h2 className="sec">Estrategia</h2>
      <div className="panel">
        <label>Notas para el partido<textarea rows={4} value={notes} maxLength={2000} placeholder="Ej.: presión alta los primeros 15 minutos, cambios al minuto 25…" onChange={(e) => change(() => setNotes(e.target.value))} /></label>
        <span className="muted small">La estrategia no se comparte en el mensaje.</span>
      </div>

      <a className="btn share" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Compartir formación por WhatsApp</a>
    </section>
  );
}
