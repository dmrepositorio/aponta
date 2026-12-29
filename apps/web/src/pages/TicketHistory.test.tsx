import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn() } }));
const url = '/tickets/t1/audits';
const events: Array<{
  id: string;
  action: string;
  prevVal: string | null;
  newVal: string;
  createdAt: string;
  user: { name: string } | null;
}> = [
  {
    id: '1',
    action: 'ASSIGNED',
    prevVal: null,
    newVal: 'u1',
    createdAt: '2026-09-30T14:00:00Z',
    user: { name: 'Agent Smith' },
  },
  {
    id: '2',
    action: 'PRIORITY_CHANGED',
    prevVal: 'LOW',
    newVal: 'HIGH',
    createdAt: '2026-09-30T15:00:00Z',
    user: null,
  },
];

async function openTicket({
  role = 'AGENT',
  sections = ['GENERAL_INFO', 'GITHUB', 'HISTORY', 'WORKLOGS'],
  tab = 'geral',
  allowed = true,
  fail = false,
  audits = events,
}: {
  role?: 'AGENT' | 'CLIENT' | 'CLIENT_MASTER';
  sections?: string[];
  tab?: string;
  allowed?: boolean;
  fail?: boolean;
  audits?: typeof events;
} = {}) {
  vi.clearAllMocks();
  useAuthStore.setState({
    token: 'demo',
    user: { role, sub: 'u1', email: 'test@example.org' },
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/feature-flags') return { data: { 'github-chamado': true } };
    if (path === '/auth/me')
      return {
        data: {
          permissions: allowed
            ? ['CREATE_EDIT_WORKLOGS', 'MANAGE_JIRA_GITHUB_ISSUES']
            : [],
        },
      };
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
      return { data: audits };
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

it('mantém um único título junto ao cronômetro e consulta a trilha só na aba depois de GitHub', async () => {
  const user = await openTicket();
  expect(api.get).not.toHaveBeenCalledWith(url);
  const tabs = screen.getAllByRole('tab');
  expect(tabs.at(-2)).toHaveTextContent('GitHub');
  expect(tabs.at(-1)).toHaveTextContent('Histórico');
  await user.click(tabs[tabs.length - 1]);
  const title = screen.getByRole('heading', { level: 1 });
  expect(title).toBeVisible();
  expect(
    within(title.closest('header')!).getByRole('button', {
      name: 'Iniciar apontamento',
    }),
  ).toBeVisible();
  const timeline = await screen.findByRole('list', {
    name: 'Alterações do chamado',
  });
  const items = within(timeline).getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('Sistema');
  expect(items[1]).toHaveTextContent('Agent Smith');
  expect(items[1]).toHaveTextContent('30/09/2026 11:00');
  expect(timeline).not.toHaveTextContent('UTC');
  await user.click(tabs[0]);
  expect(screen.queryByText('Agent Smith')).toBeNull();
});

it.each(['CLIENT', 'CLIENT_MASTER'] as const)(
  'bloqueia a aba interna por link direto para %s',
  async (role) => {
    await openTicket({ role, tab: 'historico' });
    expect(screen.queryByRole('tab', { name: 'Histórico' })).toBeNull();
    expect(screen.getByTestId('tab-panel-geral')).not.toHaveClass('hidden');
    expect(api.get).not.toHaveBeenCalledWith(url);
    expect(screen.queryByTestId('ticket-header-timer')).toBeNull();
  },
);

it('não consulta seções indisponíveis na mesa', async () => {
  await openTicket({ sections: ['GENERAL_INFO'], tab: 'historico' });
  expect(screen.getByTestId('tab-panel-geral')).not.toHaveClass('hidden');
  expect(screen.queryByTestId('ticket-header-timer')).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith(url);
  expect(api.get).not.toHaveBeenCalledWith('/tickets/t1/pre-appointments');
});

it('oculta o cronômetro sem permissão de apontar', async () => {
  await openTicket({ allowed: false });
  expect(screen.queryByTestId('ticket-header-timer')).toBeNull();
});

it('distingue falha de vazio e permite nova consulta', async () => {
  const user = await openTicket({ tab: 'historico', fail: true });
  await user.click(
    await screen.findByRole('button', { name: 'Tentar novamente' }),
  );
  expect(await screen.findByText('Agent Smith')).toBeVisible();
});

it('#1065 identifica cancelamentos em português sem exibir identificadores ou JSON', async () => {
  const audits = ['WORKLOG_CANCELLED', 'PRE_APPOINTMENT_CANCELLED'].map(
    (action, index) => ({
      ...events[1],
      id: String(index),
      action,
      prevVal: 'registro-interno',
      newVal: JSON.stringify({
        authorId: 'autor-interno',
        startTime: '2026-12-28T13:00:00Z',
        minutes: 90,
      }),
    }),
  );
  await openTicket({ tab: 'historico', audits });
  const timeline = await screen.findByRole('list', {
    name: 'Alterações do chamado',
  });
  expect(timeline).toHaveTextContent('Apontamento cancelado');
  expect(timeline).toHaveTextContent('Pré-apontamento cancelado');
  expect(timeline).not.toHaveTextContent(
    /CANCELLED|registro-interno|autor-interno|startTime/,
  );
});
