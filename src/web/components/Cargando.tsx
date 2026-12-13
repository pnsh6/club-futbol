import type { ReactNode } from 'react';

const BALL = (
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="m12 7.5 4 2.9-1.5 4.7h-5L8 10.4z" />
    <path d="M12 3v4.5M21 10.4h-5M3 10.4h5M14.5 15.1l2.8 4M9.5 15.1l-2.8 4" />
  </>
);

/** Balón chico que gira: para botones y paneles. */
export function BalonGira() {
  return <svg className="balon-gira" viewBox="0 0 24 24" aria-hidden="true">{BALL}</svg>;
}

/**
 * Aviso de carga con el balón del club. Por defecto ocupa la pantalla (balón que rebota con su sombra);
 * con `chico` va en línea dentro de un panel. Aparece con un pequeño retraso para no parpadear si la carga es rápida.
 */
export function Cargando({ texto = 'Cargando…', chico = false }: { texto?: string; chico?: boolean }) {
  if (chico) return <p className="cargando-chico" role="status"><BalonGira />{texto}</p>;
  return (
    <div className="cargando" role="status">
      <span className="balon-bota" aria-hidden="true"><svg viewBox="0 0 24 24">{BALL}</svg><i /></span>
      <span>{texto}</span>
    </div>
  );
}

/** Contenido de un botón: mientras `si`, muestra el balón girando y `texto` (o lo mismo de siempre). */
export function Ocupado({ si, texto, children }: { si: boolean; texto?: string; children: ReactNode }) {
  if (!si) return <>{children}</>;
  return <><BalonGira />{texto ?? children}</>;
}
