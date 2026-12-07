import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PitchSelector } from '../../src/web/components/PitchSelector';
import { POSITIONS } from './mock-api';

it('un toque marca principal; nueva principal degrada la anterior', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<PitchSelector positions={POSITIONS} value={{}} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delantero centro: sin marcar' }));
  expect(onChange).toHaveBeenLastCalledWith({ DC: 'principal' });
  rerender(<PitchSelector positions={POSITIONS} value={{ DC: 'principal' }} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Extremo izquierdo: sin marcar' }));
  expect(onChange).toHaveBeenLastCalledWith({ DC: 'secundaria', EI: 'principal' });
  expect(screen.getByText('1 toque: principal · 2 toques: secundaria · 3 toques: se quita')).toBeInTheDocument();
});
