import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { pageAllowed, useMe } from '../auth';
import { BallIcon, CashIcon, KeyIcon, TagIcon } from '../components/Icons';

export const CONFIG_ITEMS: { to: string; label: string; hint: string; icon: ReactNode }[] = [
  { to: '/configuracion/categorias', label: 'Categorías y temporadas', hint: 'Crear series, edades, cupos y qué juega cada año', icon: <TagIcon /> },
  { to: '/configuracion/liga', label: 'Liga y partidos', hint: 'Página de la liga de cada serie y lectura diaria', icon: <BallIcon /> },
  { to: '/configuracion/cuotas', label: 'Cuotas y caja', hint: 'Montos, calendario de cobro, saldo inicial y tipos de gasto', icon: <CashIcon /> },
  { to: '/usuarios', label: 'Usuarios y accesos', hint: 'Quién entra a la app y qué ve', icon: <KeyIcon /> },
];

/** Configuración: todo lo que se ajusta una vez y se cambia poco. */
export default function Configuracion() {
  const me = useMe();
  const items = CONFIG_ITEMS.filter((x) => pageAllowed(me.role, x.to));
  return (
    <section>
      <header className="page-head"><h1>Configuración</h1></header>
      <div className="panel">
        <ul className="plain menu-list">
          {items.map((x) => (
            <li key={x.to}><Link to={x.to}><span className="mi">{x.icon}</span><span className="grow"><span>{x.label}</span><small className="muted">{x.hint}</small></span><span className="muted" aria-hidden="true">›</span></Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
