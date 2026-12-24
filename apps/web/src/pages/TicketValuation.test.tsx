import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn() } }));
const base = {
  ticketId: 't1',
  minutes: 60,
  startTime: '2026-10-15T09:00:00Z',
  endTime: '2026-10-15T10:00:00Z',
  author: { name: 'Ana' },
  valuationType: 'CONTRACT',
  billable: true,
  valueCents: 6000,
};
const logs = [
  {
    ...base,
    id: 'a',
    valuationSnapshot: {
      contractName: 'Suporte',
      segments: [
        { coveredMinutes: 30, excessMinutes: 0, amountCents: 0 },
        { coveredMinutes: 0, excessMinutes: 30, amountCents: 6000 },
      ],
    },
  },
  { ...base, id: 'b', valuationType: 'MANUAL', valueCents: null, value: 10.55 },
  { ...base, id: 'c', valuationType: 'BONUS' },
  { ...base, id: 'd', valuationType: 'GUARANTEE' },
  { ...base, id: 'e', billable: false },
];
async function openTicket({
  entries = logs as unknown[],
  values = true,
  operate = true,
  section = true,
  fail = false,
  client = false,
} = {}) {
  vi.clearAllMocks();
  useAuthStore.setState({
    token: 'demo',
    user: {
      role: client ? 'CLIENT_MASTER' : 'ADMIN',
      sub: 'u',
      email: 'user@example.org',
    },
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/auth/me')
      return {
        data: {
          isAdmin: true,
          isRbacPermissionOnly: true,
          canViewTicketValues: values,
          permissions: operate ? ['CREATE_EDIT_WORKLOGS'] : [],
        },
      };
    if (path === '/tickets/t1')
      return {
        data: {
          id: 't1',
          protocol: 'AP-1',
          title: 'Rede',
          description: 'Teste',
          priority: 'HIGH',
          status: 'OPEN',
          serviceDeskId: 's1',
          serviceDesk: {
            ticketSections: [
              { key: 'GENERAL_INFO', enabled: true },
              { key: 'VALUATION', enabled: section },
            ],
          },
        },
      };
    if (path === '/tickets/t1/worklogs') {
      if (fail) {
        fail = false;
        throw new Error('offline');
      }
      return { data: entries };
    }
    return { data: [] };
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/tickets/t1?tab=valorizacao']}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Rede' });
}

it('confere os ciclos, o legado e itens sem cobrança uma vez por lançamento', async () => {
  await openTicket();
  const panel = within(await screen.findByTestId('tab-panel-valorizacao'));
  expect(await panel.findByText('R$ 70,55')).toBeVisible();
  expect(panel.getAllByRole('listitem')).toHaveLength(5);
  expect(panel.getAllByText('R$ 0,00')).toHaveLength(3);
  expect(panel.getByText(/30 min de franquia/)).toBeVisible();
  expect(panel.getByText(/30 min excedentes/)).toBeVisible();
  expect(panel.queryByRole('button', { name: /valor extra/i })).toBeNull();
});

it('distingue subtotal, valor desconhecido e liberação pendente', async () => {
  await openTicket({
    entries: [
      { ...base, id: 'a', approvalStatus: 'PENDING' },
      { ...base, id: 'b', valueCents: null },
      {
        ...base,
        id: 'c',
        valuationSnapshot: {
          segments: [{ amountCents: null }, { amountCents: 125 }],
        },
      },
    ],
  });
  expect(await screen.findByText('R$ 61,25')).toBeVisible();
  expect(screen.getByText('Subtotal conhecido')).toBeVisible();
  expect(screen.getByText('Aguardando aprovação')).toBeVisible();
  expect(screen.getByText('Sem valor definido')).toBeVisible();
});

it('permite tentar de novo e distingue falha de lista vazia', async () => {
  await openTicket({ entries: [], fail: true });
  await userEvent
    .setup()
    .click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText(/Nenhum apontamento/)).toBeVisible();
});
it.each([
  { values: false },
  { operate: false },
  { section: false },
  { client: true },
])('protege acesso direto %j', async (options) => {
  await openTicket(options);
  expect(screen.queryByRole('tab', { name: 'Valorização' })).toBeNull();
  expect(screen.queryByTestId('tab-panel-valorizacao')).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith('/tickets/t1/worklogs');
});
