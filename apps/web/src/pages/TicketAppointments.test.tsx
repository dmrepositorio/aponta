import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
const read = 'VIEW_ALL_SCHEDULES',
  create = 'CREATE_TICKET_SCHEDULING',
  url = '/appointments';
async function openTicket(
  permissions: string[],
  sections: string[] = [],
  tab = 'compromissos',
  fail = false,
) {
  let saved = false;
  vi.mocked(api.post).mockImplementation(async () => {
    saved = true;
    return { data: { id: 'a1' } };
  });
  vi.clearAllMocks();
  useAuthStore.setState({
    token: 'demo',
    user: { role: 'AGENT', sub: 'u1', email: 'test@example.org' },
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/auth/me') return { data: { permissions } };
    if (path === '/tickets/t1')
      return {
        data: {
          id: 't1',
          title: 'Rede da matriz',
          protocol: 'AP-1',
          priority: 'HIGH',
          status: 'OPEN',
          description: 'Teste',
          serviceDeskId: 's1',
          serviceDesk: {
            ticketSections: sections.map((key) => ({ key, enabled: true })),
          },
        },
      };
    if (path === url) {
      if (fail) {
        fail = false;
        throw new Error('offline');
      }
      return {
        data: saved
          ? [
              {
                id: 'a1',
                ticketId: 't1',
                title: 'Rede da matriz',
                type: 'AGENDA',
                user: { name: 'Ana' },
                startTime: '2026-10-15T11:00:00Z',
                endTime: '2026-10-15T12:00:00Z',
              },
            ]
          : [],
      };
    }
    return { data: [] };
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/tickets/t1?tab=' + tab]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Rede da matriz');
  return userEvent.setup();
}

it('consulta sob demanda e salva na Agenda sem permitir trocar o chamado', async () => {
  const user = await openTicket([read, create], [], 'geral');
  expect(vi.mocked(api.get).mock.calls.some(([path]) => path === url)).toBe(
    false,
  );
  await user.click(screen.getByRole('tab', { name: 'Compromissos' }));
  await screen.findByText(/Nenhum compromisso/);
  expect(api.get).toHaveBeenCalledWith(url, { params: { ticketId: 't1' } });
  await user.click(screen.getByRole('button', { name: 'Novo compromisso' }));
  const modal = within(await screen.findByRole('dialog'));
  expect(modal.getByText(/AP-1/)).toBeVisible();
  expect(modal.queryByLabelText('Desvincular chamado')).toBeNull();
  expect(modal.queryByRole('combobox', { name: 'Tipo de Evento' })).toBeNull();
  expect(modal.queryByLabelText('Título')).toBeNull();
  expect(modal.getByText('Rede da matriz')).toBeVisible();
  await user.click(modal.getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByText('Ana')).toBeVisible();
  expect(api.post).toHaveBeenCalledWith(
    url,
    expect.objectContaining({
      ticketId: 't1',
      type: 'AGENDA',
      title: 'Rede da matriz',
    }),
  );
});

it('leitura permite repetir consulta com falha sem oferecer escrita', async () => {
  const user = await openTicket([read], [], 'compromissos', true);
  await user.click(
    await screen.findByRole('button', { name: 'Tentar novamente' }),
  );
  expect(await screen.findByText(/Nenhum compromisso/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Novo compromisso' })).toBeNull();
});

it('permite somente criar sem requisitar a lista', async () => {
  await openTicket([create]);
  expect(
    await screen.findByRole('button', { name: 'Novo compromisso' }),
  ).toBeVisible();
  expect(vi.mocked(api.get).mock.calls.some(([path]) => path === url)).toBe(
    false,
  );
});

it.each([
  { permissions: [], sections: [] },
  { permissions: [read, create], sections: ['GENERAL_INFO'] },
])(
  'bloqueia o link direto por permissão ou mesa %j',
  async ({ permissions, sections }) => {
    await openTicket(permissions, sections);
    await waitFor(() =>
      expect(screen.queryByRole('tab', { name: 'Compromissos' })).toBeNull(),
    );
    expect(vi.mocked(api.get).mock.calls.some(([path]) => path === url)).toBe(
      false,
    );
  },
);
