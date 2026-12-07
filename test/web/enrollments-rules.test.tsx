import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { EnrollmentsEditor } from '../../src/web/components/EnrollmentsEditor';

const base = { kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, maxAge: null, seniorityYears: 3 } as const;
const categories = [
  { ...base, id: 'sen', name: 'Senior', minAge: 28, exceptionSlots: 3, senioritySlots: 1, maxPlayers: 30 },
  { ...base, id: 'dia', name: 'Diamante', minAge: 50, exceptionSlots: 0, senioritySlots: 0, maxPlayers: 30 },
  { ...base, id: 'for', name: 'Formativo', minAge: null, exceptionSlots: 0, senioritySlots: 0, maxPlayers: null },
];
const empty = { principal: '', additional: [], shirts: {} };

it('solo muestra como seleccionables las categorías que el jugador cumple', () => {
  render(<EnrollmentsEditor categories={categories as any} value={empty} onChange={() => {}} birthDate="1999-05-05" season={2026} yearsInClub={0} usage={{ sen: { total: 10, exceptions: 1, seniority: 0 } }} />);
  expect(screen.getByRole('radio', { name: /Senior.*excepción \(cupo 2 de 3\)/ })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Formativo' })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: /Diamante/ })).not.toBeInTheDocument();
  expect(screen.getByText('No cumple la edad: Diamante')).toBeInTheDocument();
});

it('bloquea la categoría cuando no quedan cupos', () => {
  render(<EnrollmentsEditor categories={categories as any} value={empty} onChange={() => {}} birthDate="1980-01-01" season={2026} yearsInClub={0} usage={{ sen: { total: 30, exceptions: 0, seniority: 0 } }} />);
  expect(screen.queryByRole('radio', { name: /Senior/ })).not.toBeInTheDocument();
  expect(screen.getByText('Cupo lleno (30/30): Senior')).toBeInTheDocument();
});

it('sin fecha de nacimiento pide ingresarla y no muestra categorías', () => {
  render(<EnrollmentsEditor categories={categories as any} value={empty} onChange={() => {}} birthDate="" season={2026} yearsInClub={0} usage={{}} />);
  expect(screen.getByText(/Ingresa la fecha de nacimiento/)).toBeInTheDocument();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
});

it('la principal no aparece entre las adicionales y tocarla de nuevo la quita', async () => {
  const onChange = vi.fn();
  render(<EnrollmentsEditor categories={categories as any} value={{ principal: 'sen', additional: [], shirts: {} }} onChange={onChange} birthDate="1980-01-01" season={2026} yearsInClub={0} usage={{}} />);
  expect(screen.getByRole('radio', { name: 'Senior' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.queryByRole('checkbox', { name: 'Senior' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Formativo' }));
  expect(onChange).toHaveBeenLastCalledWith({ principal: 'sen', additional: ['for'], shirts: {} });
  await userEvent.click(screen.getByRole('radio', { name: 'Senior' }));
  expect(onChange).toHaveBeenLastCalledWith({ principal: '', additional: [], shirts: {} });
});
