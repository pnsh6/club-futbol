import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DocumentsPanel } from '../../src/web/components/DocumentsPanel';
import { mockApi } from './mock-api';

const docs = [{ id: 'd1', docType: 'cedula' as const, fileName: 'cedula.pdf', expiresOn: null, expiry: 'sin_vencimiento' as const, url: '/api/files/documents/p/d1' }];

it('pide confirmación antes de quitar un documento', async () => {
  const fetch = mockApi({ 'DELETE /api/documents/:id': { ok: true } });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const onChange = vi.fn();
  render(<DocumentsPanel playerId="p" documents={docs} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Quitar cedula.pdf' }));
  expect(confirm).toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  await userEvent.click(screen.getByRole('button', { name: 'Quitar cedula.pdf' }));
  expect(fetch).toHaveBeenCalledTimes(1);
});
