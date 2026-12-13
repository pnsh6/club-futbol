import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Cargando, Ocupado } from '../../src/web/components/Cargando';

it('muestra el balón que rebota con el texto como aviso de estado', () => {
  const { container } = render(<Cargando texto="Cargando jugadores…" />);
  expect(screen.getByRole('status')).toHaveTextContent('Cargando jugadores…');
  expect(container.querySelector('.balon-bota')).not.toBeNull();
});

it('la versión chica usa el balón que gira', () => {
  const { container } = render(<Cargando chico />);
  expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
  expect(container.querySelector('.balon-gira')).not.toBeNull();
});

it('un botón ocupado cambia su texto y muestra el balón; libre queda igual', () => {
  const { rerender, container } = render(<button><Ocupado si={false} texto="Guardando…">Guardar</Ocupado></button>);
  expect(screen.getByRole('button')).toHaveTextContent(/^Guardar$/);
  expect(container.querySelector('.balon-gira')).toBeNull();
  rerender(<button><Ocupado si texto="Guardando…">Guardar</Ocupado></button>);
  expect(screen.getByRole('button')).toHaveTextContent('Guardando…');
  expect(container.querySelector('.balon-gira')).not.toBeNull();
});
