import type { CSSProperties, ReactNode } from 'react';

/**
 * Esqueletos con brillo: mientras llega el contenido se muestra su forma (bloques grises con un reflejo que pasa).
 * Úsalos para todo lo que no carga al instante. El balón (Cargando/Ocupado) queda para botones y procesos.
 */

/** Un bloque gris con brillo. `w`/`h` aceptan cualquier medida CSS. */
export function Hueso({ w = '100%', h = 12, r, className = '', style }: { w?: number | string; h?: number | string; r?: number | string; className?: string; style?: CSSProperties }) {
  return <i className={`hueso ${className}`} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden="true" />;
}

/** Envoltura accesible: un solo aviso "Cargando…" para lectores de pantalla. */
function Grupo({ texto = 'Cargando…', className = '', children }: { texto?: string; className?: string; children: ReactNode }) {
  return <div className={`esqueleto ${className}`} role="status" aria-busy="true" aria-label={texto}>{children}</div>;
}

/** Forma de la tarjeta granate del próximo partido. */
export function EsqueletoPartido({ botones = false }: { botones?: boolean }) {
  return (
    <Grupo texto="Cargando próximo partido…" className="hero sk-hero">
      <Hueso w="46%" h={11} />
      <div className="teams">
        <div><Hueso w={60} h={60} r="50%" className="c" /><Hueso w="60%" h={12} className="c" /></div>
        <div className="when"><Hueso w={74} h={26} /><Hueso w={84} h={10} className="c" /></div>
        <div><Hueso w={60} h={60} r="50%" className="c" /><Hueso w="70%" h={12} className="c" /></div>
      </div>
      <Hueso w="34%" h={13} className="c" />
      <Hueso h={8} r={9} />
      <div className="sk-row"><Hueso w="22%" h={10} /><Hueso w="22%" h={10} /><Hueso w="30%" h={10} /></div>
      {botones && <div className="acts"><Hueso h={44} r={999} /><Hueso h={44} r={999} /></div>}
    </Grupo>
  );
}

/** Tarjetas de números (como las de Inicio). */
export function EsqueletoKpis({ n = 4 }: { n?: number }) {
  return (
    <Grupo texto="Cargando resumen…" className="hkpis">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="kpi sk-kpi"><Hueso w="55%" h={11} /><Hueso w="70%" h={24} /><Hueso w="80%" h={10} /></div>
      ))}
    </Grupo>
  );
}

/** Lista de filas (jugadores, pagos, partidos…). Con `foto`, cada fila parte con un círculo. */
export function EsqueletoLista({ filas = 6, foto = true, texto }: { filas?: number; foto?: boolean; texto?: string }) {
  return (
    <Grupo texto={texto} className="cards">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="card sk-card">
          {foto && <Hueso w={44} h={44} r="50%" />}
          <span className="sk-lines"><Hueso w={`${58 - (i % 3) * 8}%`} h={13} /><Hueso w={`${38 + (i % 2) * 10}%`} h={10} /></span>
          <Hueso w={52} h={22} r={999} />
        </div>
      ))}
    </Grupo>
  );
}

/** Un panel con título y renglones (configuración, detalle, formularios, tabla de la liga…). */
export function EsqueletoPanel({ lineas = 4, titulo = true, texto }: { lineas?: number; titulo?: boolean; texto?: string }) {
  return (
    <Grupo texto={texto} className="panel sk-panel">
      {titulo && <Hueso w="40%" h={16} />}
      {Array.from({ length: lineas }, (_, i) => (
        <div key={i} className="sk-row"><Hueso w={`${46 - (i % 3) * 8}%`} h={12} /><Hueso w={`${18 + (i % 2) * 8}%`} h={12} /></div>
      ))}
    </Grupo>
  );
}

/** Cabecera de jugador (foto al centro, nombre, datos) y paneles debajo. */
export function EsqueletoFicha({ paneles = 2 }: { paneles?: number }) {
  return (
    <Grupo texto="Cargando jugador…">
      <div className="panel ficha-head sk-head">
        <Hueso w={96} h={96} r="50%" />
        <Hueso w="52%" h={20} />
        <Hueso w="64%" h={12} />
        <Hueso w="34%" h={10} />
      </div>
      {Array.from({ length: paneles }, (_, i) => <EsqueletoPanelBody key={i} lineas={4 - i} />)}
    </Grupo>
  );
}
function EsqueletoPanelBody({ lineas }: { lineas: number }) {
  return (
    <div className="panel sk-panel">
      <Hueso w="40%" h={16} />
      {Array.from({ length: lineas }, (_, i) => <div key={i} className="sk-row"><Hueso w={`${46 - (i % 3) * 8}%`} h={12} /><Hueso w="22%" h={12} /></div>)}
    </div>
  );
}

/** Página genérica: título y paneles. Para pantallas sin una forma propia. */
export function EsqueletoPagina({ paneles = 2, texto }: { paneles?: number; texto?: string }) {
  return (
    <Grupo texto={texto}>
      <Hueso w="45%" h={26} style={{ margin: '6px 0 16px' }} />
      {Array.from({ length: paneles }, (_, i) => <EsqueletoPanelBody key={i} lineas={5 - i} />)}
    </Grupo>
  );
}
