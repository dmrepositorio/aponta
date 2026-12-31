import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import type { Ticket } from '../../hooks/useTickets';
import { TicketKanban } from './TicketKanban';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));
const ticket = {
  id: 't1',
  protocol: 'AP-1',
  status: 'OPEN',
  stageId: 'a',
  title: 'Rede',
  serviceDeskId: 'mesa',
  priority: 'LOW',
  createdAt: '2026-12-10T12:00:00Z',
} as Ticket;
const move = () => screen.findByRole('button', { name: 'Mover AP-1' });
function show(groupBy: string, edit = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // A página de detalhe pode ter sido aberta antes do quadro.
  client.setQueryData(['tickets', ticket.id], ticket);
  client.setQueryData(['tickets', 'authorization-count'], 3);
  useAuthStore.setState({
    token: 'teste',
    user: {
      sub: 'a',
      email: 'a@example.test',
      role: edit ? 'AGENT' : 'CLIENT_MASTER',
    },
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/auth/me')
      return { data: { permissions: edit ? ['EDIT_TICKETS'] : [] } };
    if (path.includes('/screen-preferences/')) return { data: { groupBy } };
    if (path === '/service-desks')
      return { data: [{ id: 'mesa', name: 'Suporte' }] };
    if (path === '/service-desks/mesa/stages')
      return {
        data: ['a', 'b', 'c'].map((id, i) => ({
          id,
          name: 'Etapa ' + id,
          position: i,
          isInitial: !i,
          transitionToIds: i ? [] : ['b'],
        })),
      };
    if (path === '/tickets/t1')
      return { data: { ...ticket, allowedStatuses: ['IN_PROGRESS'] } };
    throw new Error(path);
  });
  vi.mocked(api.patch).mockResolvedValue({ data: ticket });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TicketKanban
          initialServiceDeskId="mesa"
          tickets={[ticket]}
          isLoading={false}
          isError={false}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  useAuthStore.setState({ user: null, token: null });
});
it.each(['stage', 'status'])(
  'sem edição não arrasta nem move em %s',
  async (group) => {
    show(group, false);
    const card = await screen.findByText('Rede');
    expect(card.closest('[data-rfd-drag-handle-draggable-id]')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Mover AP-1' }),
    ).not.toBeInTheDocument();
  },
);
it.each(['agent', 'priority'])(
  'agrupamento %s é somente leitura',
  async (group) => {
    show(group);
    await screen.findByText('Rede');
    expect(
      screen.queryByRole('button', { name: 'Mover AP-1' }),
    ).not.toBeInTheDocument();
  },
);
it('oferece só estágios permitidos e move por teclado', async () => {
  show('stage');
  const user = userEvent.setup();
  const trigger = await move();
  trigger.focus();
  await user.keyboard('{Enter}');
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.queryByText('Etapa c')).not.toBeInTheDocument();
  const dest = dialog.getByRole('button', { name: 'Etapa b' });
  dest.focus();
  await user.keyboard('{Enter}');
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith('/tickets/t1/stage', {
      stageId: 'b',
    }),
  );
  expect(api.patch).toHaveBeenCalledTimes(1);
});
it('com mesa e agrupamento por status usa destinos do detalhe, permite cancelar e muda somente o status', async () => {
  show('status');
  const user = userEvent.setup();
  const trigger = await move();
  expect(api.get).not.toHaveBeenCalledWith('/tickets/t1');
  await user.click(trigger);
  const dialog = within(await screen.findByRole('dialog'));
  await dialog.findByRole('button', { name: 'Em Andamento' });
  expect(dialog.queryByText('Fechado')).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(api.patch).not.toHaveBeenCalled();
  await user.click(trigger);
  await user.click(
    await within(await screen.findByRole('dialog')).findByRole('button', {
      name: 'Em Andamento',
    }),
  );
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith('/tickets/t1/status', {
      status: 'IN_PROGRESS',
    }),
  );
  expect(api.patch).toHaveBeenCalledTimes(1);
});
