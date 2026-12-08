import type { ReactNode } from 'react';
import { formatRut } from '../../shared/rut';
import type { PlayerDetail, Position } from '../../shared/types';
import { shortName } from '../../shared/names';

/** Subtítulo común: categoría principal con número, posición y edad. */
export function playerSubtitle(d: PlayerDetail, positions: Position[]): string {
  const p = d.player;
  const principal = d.enrollments.current.find((e) => e.role === 'principal');
  const pos = p.primaryPosition ? positions.find((x) => x.code === p.primaryPosition)?.name ?? p.primaryPosition : null;
  return [
    principal && `${principal.categoryName}${principal.shirtNumber !== null && principal.shirtNumber !== undefined ? ` #${principal.shirtNumber}` : ''}`,
    pos,
    p.age !== undefined && p.age !== null ? `${p.age} años` : null,
  ].filter((x): x is string => Boolean(x)).map((x) => x.replace(/ /g, '\u00a0')).join(' · ');
}

/**
 * Cabecera del jugador, igual en todas las secciones: foto, nombre, subtítulo y RUT.
 * Cada sección elige sus herramientas (arriba a la derecha), sus datos (chips) y sus botones.
 */
export default function PlayerHeader({ detail, positions, tools, facts, actions, actionsLabel }: {
  detail: PlayerDetail;
  positions: Position[];
  tools?: ReactNode;
  facts?: ReactNode;
  actions?: ReactNode;
  actionsLabel?: string;
}) {
  const p = detail.player;
  return (
    <header className="panel ficha-head">
      {p.photoUrl ? <img className="photo" src={p.photoUrl} alt={`Foto de ${p.firstNames}`} /> : <span className="photo placeholder" aria-hidden="true">{p.firstNames?.[0]}</span>}
      <div className="ficha-id">
        <h1 className="one-line" title={`${p.firstNames} ${p.lastNames}`}>{shortName(p.firstNames, p.lastNames)}</h1>
        <p className="ficha-sub">{playerSubtitle(detail, positions)}</p>
        {p.rut && <p className="muted small">RUT {formatRut(p.rut)}</p>}
      </div>
      {tools && <div className="ficha-tools">{tools}</div>}
      {facts && <div className="ficha-facts">{facts}</div>}
      {actions && <nav className="ficha-actions" aria-label={actionsLabel ?? 'Acciones'}>{actions}</nav>}
    </header>
  );
}
