import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { MesaSaveProvider } from './mesaSave';
import { ServiceDeskSlaEditor } from './ServiceDeskSlaEditor';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), patch: vi.fn() } }));

it('preserva a lista original e o rascunho após atualização em segundo plano e conflito', async () => {
  const user = userEvent.setup();
  const client = new QueryClient();
  const original = { id: 'old', name: 'Original' };
  const alpha = { id: 'alpha', name: 'Alpha' };
  const beta = { id: 'beta', name: 'Beta' };
  vi.mocked(api.get).mockResolvedValue({ data: [original, alpha, beta] });
  vi.mocked(api.patch).mockRejectedValue({
    isAxiosError: true,
    response: { status: 409 },
  });
  const editor = (organizations: (typeof original)[]) => (
    <QueryClientProvider client={client}>
      <MesaSaveProvider>
        <ServiceDeskSlaEditor deskId="desk" initial={{ organizations }} />
      </MesaSaveProvider>
    </QueryClientProvider>
  );
  const view = render(editor([original]));
  await user.click(
    screen.getByRole('button', { name: /editar cliente e sla/i }),
  );
  await user.selectOptions(
    await screen.findByLabelText(/adicionar cliente/i, { selector: 'select' }),
    'beta',
  );
  view.rerender(editor([original, alpha]));
  await user.click(
    screen.getByRole('button', { name: /salvar cliente e sla/i }),
  );
  expect(api.patch).toHaveBeenCalledWith(
    '/service-desks/desk',
    expect.objectContaining({
      expectedOrganizationIds: ['old'],
      organizationIds: ['old', 'beta'],
    }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Vínculos alterados simultaneamente; recarregue a mesa',
  );
  expect(
    screen.getByRole('button', { name: 'Desvincular Beta' }),
  ).toBeInTheDocument();
});
