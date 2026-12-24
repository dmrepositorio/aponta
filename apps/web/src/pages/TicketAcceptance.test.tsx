import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
const url = '/tickets/t1/acceptance';
const pending = {
  id: 'r1',
  mode: 'REMOTE',
  status: 'PENDING',
  summary: 'Impressora reparada.',
  createdAt: '2026-12-24T15:00:00Z',
};
async function openTicket({
  client = false,
  other = false,
  section = true,
  flag = true,
  allowed = true,
  existing = false,
  remote = true,
  canManage = true,
  fail = false,
} = {}) {
  vi.clearAllMocks();
  useAuthStore.setState({
    token: 'demo',
    user: {
      role: client ? 'CLIENT_MASTER' : 'AGENT',
      sub: client && !other ? 'requester' : 'u1',
      email: 'user@example.org',
    },
  });
  let acceptance: object | null = existing ? pending : null;
  vi.mocked(api.post).mockImplementation(async (path) => {
    acceptance =
      path === url
        ? pending
        : path.endsWith('/cancel')
          ? null
          : {
              ...pending,
              status: 'CONFIRMED',
              signerName: 'Ana',
              confirmedAt: '2026-12-24T15:01:00Z',
            };
    return { data: {} };
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/feature-flags')
      return { data: { 'aceite-atendimento': flag } };
    if (path === '/auth/me')
      return {
        data: { permissions: allowed && !client ? ['EDIT_TICKETS'] : [] },
      };
    if (path === '/tickets/t1')
      return {
        data: {
          id: 't1',
          protocol: 'AP-1',
          title: 'Rede',
          requesterId: 'requester',
          description: 'Teste',
          priority: 'HIGH',
          status: 'OPEN',
          serviceDeskId: 's1',
          serviceDesk: {
            ticketSections: [
              { key: 'GENERAL_INFO', enabled: true },
              { key: 'E_SIGNATURE', enabled: section },
            ],
          },
        },
      };
    if (path === url) {
      if (fail) {
        fail = false;
        throw new Error('offline');
      }
      return {
        data: {
          acceptance,
          requesterName: 'Ana',
          canManage,
          canRequestRemote: remote,
        },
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
      <MemoryRouter initialEntries={['/tickets/t1?tab=assinatura']}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Rede' });
  return userEvent.setup();
}

it('solicita o aceite do resumo para o solicitante e permite cancelar', async () => {
  const user = await openTicket();
  const summary = await screen.findByLabelText(/Resumo do atendimento/);
  const send = screen.getByRole('button', { name: 'Solicitar pelo portal' });
  expect(send).toBeDisabled();
  await user.type(summary, 'Impressora reparada.');
  await user.click(send);
  expect(api.post).toHaveBeenCalledWith(url, {
    mode: 'REMOTE',
    summary: pending.summary,
    requesterId: 'requester',
  });
  await user.click(
    await screen.findByRole('button', { name: 'Cancelar solicitação' }),
  );
  expect(api.post).toHaveBeenCalledWith(url + '/r1/cancel', {});
  expect(await screen.findByLabelText(/Resumo do atendimento/)).toBeVisible();
});

it('mostra o resumo na coleta presencial e permite desistir sem registrar', async () => {
  const user = await openTicket({ remote: false });
  await user.type(
    await screen.findByLabelText(/Resumo do atendimento/),
    'Rede testada',
  );
  expect(
    screen.queryByRole('button', { name: 'Solicitar pelo portal' }),
  ).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Assinar na tela' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText('Rede testada')).toBeVisible();
  await user.type(dialog.getByLabelText(/Nome de quem assina/), 'Ana');
  await user.click(dialog.getByRole('checkbox'));
  expect(
    dialog.getByRole('button', { name: 'Confirmar assinatura' }),
  ).toBeDisabled();
  await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
  expect(api.post).not.toHaveBeenCalled();
});

it('o solicitante confirma a versão lida explicitamente, mesmo sem a aba interna', async () => {
  const user = await openTicket({ client: true, existing: true });
  expect(await screen.findByText(pending.summary)).toBeVisible();
  expect(api.post).not.toHaveBeenCalled();
  const confirm = screen.getByRole('button', { name: 'Confirmar aceite' });
  expect(confirm).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: /Li o resumo/ }));
  await user.click(confirm);
  expect(api.post).toHaveBeenCalledWith(url + '/r1/confirm', {
    confirmed: true,
  });
  expect(await screen.findByText('Aceite confirmado')).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Cancelar solicitação' }),
  ).toBeNull();
});

it.each([
  { flag: false },
  { section: false },
  { allowed: false },
  { client: true, other: true },
])('não expõe controles ou consulta sem acesso %j', async (options) => {
  await openTicket(options);
  expect(
    screen.queryByRole('tab', { name: 'Assinatura eletrônica' }),
  ).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith(url);
});

it('falha de leitura não oferece coleta duplicada', async () => {
  const user = await openTicket({ fail: true });
  await user.click(
    await screen.findByRole('button', { name: 'Tentar novamente' }),
  );
  expect(await screen.findByLabelText(/Resumo do atendimento/)).toBeVisible();
});

it.each([true, false])(
  'mesa de consulta não permite solicitar ou cancelar, pendente %s',
  async (existing) => {
    await openTicket({ existing, canManage: false });
    expect(
      await screen.findByText(/Somente atendentes vinculados/),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Cancelar solicitação' }),
    ).toBeNull();
    expect(screen.queryByLabelText(/Resumo do atendimento/)).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  },
);
