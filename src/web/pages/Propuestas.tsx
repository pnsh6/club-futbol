import { useState } from 'react';
import { Link } from 'react-router';
import type { ProposalItem } from '../../shared/types';
import { ApiFailure, api, failureText } from '../api';
import { EsqueletoPanel } from '../components/Esqueleto';
import { useToast } from '../toast';
import { useAsync } from '../useAsync';

/** Posición y antigüedad que propusieron los jugadores: el club las acepta o las descarta. */
export default function Propuestas() {
  const res = useAsync(() => api.players.proposals(), []);
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const review = async (x: ProposalItem, accept: boolean) => {
    setBusy(x.playerId);
    try {
      await api.players.reviewProposal(x.playerId, accept);
      toast(accept ? `Ficha de ${x.shortName} actualizada` : `Propuesta de ${x.shortName} descartada`);
      res.reload();
    } catch (e) { toast(e instanceof ApiFailure ? failureText(e) : 'No se pudo guardar', { tone: 'bad' }); }
    setBusy('');
  };
  return (
    <section>
      <header className="page-head"><h1>Propuestas de jugadores</h1></header>
      <p className="muted small">Lo que cada jugador indicó al completar sus datos. Si aceptas un año, queda con ingreso el 1 de enero; puedes afinar la fecha en su ficha. Eso también puede sumarle cuotas de la temporada en curso, desde que partió el cobro.</p>
      {res.error && <p className="error" role="alert">No se pudieron cargar las propuestas.</p>}
      {!res.data && !res.error && <EsqueletoPanel lineas={3} titulo={false} texto="Cargando propuestas…" />}
      {res.data && !res.data.items.length && <div className="panel"><p className="muted">No hay propuestas por revisar.</p></div>}
      {res.data?.items.map((x) => (
        <article className="panel" key={x.playerId} aria-label={x.fullName}>
          <div className="caja-head">
            <h2>{x.shortName}</h2>
            <Link to={`/jugadores/${x.playerId}`}>Ver ficha</Link>
          </div>
          <dl className="facts">
            {x.categoryName && <div className="row"><dt>Categoría</dt><dd>{x.categoryName}</dd></div>}
            {x.position && <div className="row"><dt>Posición</dt><dd>{x.positionName ?? x.position}</dd></div>}
            {x.joinedYear && <div className="row"><dt>En el club desde</dt><dd>{x.joinedYear}</dd></div>}
          </dl>
          <div className="actions" data-w>
            <button type="button" className="btn" disabled={busy === x.playerId} onClick={() => review(x, false)}>Descartar</button>
            <button type="button" className="btn primary" disabled={busy === x.playerId} onClick={() => review(x, true)}>Aceptar</button>
          </div>
        </article>
      ))}
    </section>
  );
}
