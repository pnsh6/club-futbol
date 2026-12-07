import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PitchSelector } from '../../src/web/components/PitchSelector';
import { POSITIONS } from './mock-api';

it('numera las posiciones en el orden en que se tocan', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<PitchSelector positions={POSITIONS} value={[]} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delantero centro: sin marcar' }));
  expect(onChange).toHaveBeenLastCalledWith(['DC']);
  rerender(<PitchSelector positions={POSITIONS} value={['DC']} onChange={onChange} />);
  expect(screen.getByRole('button', { name: 'Delantero centro: 1, principal' })).toHaveTextContent('1');
  await userEvent.click(screen.getByRole('button', { name: 'Extremo izquierdo: sin marcar' }));
  expect(onChange).toHaveBeenLastCalledWith(['DC', 'EI']);
  rerender(<PitchSelector positions={POSITIONS} value={['DC', 'EI']} onChange={onChange} />);
  expect(screen.getByRole('button', { name: 'Extremo izquierdo: 2' })).toHaveTextContent('2');
  expect(screen.getByText(/1 = principal/)).toBeInTheDocument();
});
