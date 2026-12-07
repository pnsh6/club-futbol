import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { EnrollmentsEditor } from '../../src/web/components/EnrollmentsEditor';

const base = { kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, maxAge: null, seniorityYears: 3 } as const;
const categories = [
  { ...base, id: 'sen', name: 'Senior', minAge: 28, exceptionSlots: 3, senioritySlots: 1, maxPlayers: 30 },
  { ...base, id: 'dia', name: 'Diamante', minAge: 50, exceptionSlots: 0, senioritySlots: 0, maxPlayers: 30 },
  { ...base, id: 'for', name: 'Formativo', minAge: null, exceptionSlots: 0, senioritySlots: 0, maxPlayers: null },
];
const empty = { principal: '', additional: [], shirts: {} };

it('solo habilita las categorías que el jugador cumple según su año de nacimiento', () => {
  render(<EnrollmentsEditor categories={categories as any} value={empty} onChange={() => {}} birthDate="1999-05-05" season={2026} yearsInClub={0} usage={{ sen: { total: 10, exceptions: 1, seniority: 0 } }} />);
  expect(screen.getByRole('option', { name: /Senior — excepción \(cupo 2 de 3\)/ })).not.toBeDisabled();
  expect(screen.getByRole('option', { name: /Diamante — no cumple la edad/ })).toBeDisabled();
  expect(screen.getByRole('option', { name: 'Formativo' })).not.toBeDisabled();
});

it('bloquea la categoría cuando no quedan cupos', () => {
  render(<EnrollmentsEditor categories={categories as any} value={empty} onChange={() => {}} birthDate="1980-01-01" season={2026} yearsInClub={0} usage={{ sen: { total: 30, exceptions: 0, seniority: 0 } }} />);
  expect(screen.getByRole('option', { name: /Senior — cupo lleno \(30\/30\)/ })).toBeDisabled();
});

it('sin fecha de nacimiento, las categorías con regla quedan bloqueadas', () => {
  render(<EnrollmentsEditor categories={categories as any} value={empty} onChange={() => {}} birthDate="" season={2026} yearsInClub={0} usage={{}} />);
  expect(screen.getByRole('option', { name: /Senior — falta fecha de nacimiento/ })).toBeDisabled();
  expect(screen.getByRole('option', { name: 'Formativo' })).not.toBeDisabled();
});
