import { Link, useNavigate } from 'react-router';

/**
 * "‹ Plantel": vuelve a la pantalla anterior. Si se llegó desde dentro de la app vuelve atrás
 * (conserva búsqueda, filtro y posición); si se abrió el enlace directo, va a `to`.
 */
export function BackLink({ to, label }: { to: string; label: string }) {
  const nav = useNavigate();
  const idx = (typeof window !== 'undefined' && (window.history.state as { idx?: number } | null)?.idx) || 0;
  return (
    <Link to={to} className="back" onClick={(e) => { if (idx > 0) { e.preventDefault(); nav(-1); } }}>
      ‹ {label}
    </Link>
  );
}
