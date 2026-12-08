import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import FeeConfigPanel from '../../src/web/components/FeeConfigPanel';
import { mockApi } from './mock-api';

const config = {
  seasonId: 's', settings: { startMonth: 3, endMonth: 12, dueDay: 5 },
  rates: [{ categoryId: 'sen', categoryName: 'Senior', monthlyAmount: 15000 }, { categoryId: 'jun', categoryName: 'Junior', monthlyAmount: null }],
};

it('configura calendario y montos de la temporada', async () => {
  let sent: any = null;
  mockApi({
    'GET /api/fees/config': config,
    'PUT /api/fees/config': (_u: URL, init: RequestInit) => { sent = JSON.parse(String(init.body)); return config; },
  });
  render(<FeeConfigPanel seasonId="s" seasonName="2026" />);
  expect(await screen.findByLabelText('Desde')).toHaveValue('3');
  expect(screen.getByLabelText('Hasta')).toHaveValue('12');
  expect(screen.getByLabelText('Plazo hasta el día')).toHaveValue(5);
  expect(screen.getByLabelText('Senior')).toHaveValue('15.000');
  expect(screen.getByLabelText('Junior')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '4' } });
  await userEvent.type(screen.getByLabelText('Junior'), '8000');
  await userEvent.clear(screen.getByLabelText('Senior'));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar cuotas' }));
  await waitFor(() => expect(sent).not.toBeNull());
  expect(sent).toEqual({
    seasonId: 's', settings: { startMonth: 4, endMonth: 12, dueDay: 5 },
    rates: [{ categoryId: 'sen', monthlyAmount: null }, { categoryId: 'jun', monthlyAmount: 8000 }],
  });
  expect(await screen.findByText('Guardado')).toBeInTheDocument();
});

it('muestra el error si el calendario es inválido', async () => {
  mockApi({ 'GET /api/fees/config': config, 'PUT /api/fees/config': { __status: 400, error: 'datos_invalidos' } });
  render(<FeeConfigPanel seasonId="s" seasonName="2026" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Guardar cuotas' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
});
