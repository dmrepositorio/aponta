import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { TicketDetailPage } from '../TicketDetailPage';

export const endpoint = '/tickets/t1/github-links';
export const repository = 'dmrepositorio/aponta';
const pr = { id: 'l1', repository, kind: 'PULL_REQUEST', number: 1014 };

export async function openTicket({
  role = 'AGENT',
  allowed = true,
  enabled = true,
  section = true,
  canManage = true,
  technical = {},
  github = {},
  canCreate = false,
  existing = false,
  fail = false,
  tab = 'github',
}: {
  role?: 'AGENT' | 'CLIENT' | 'CLIENT_MASTER';
  allowed?: boolean;
  enabled?: boolean;
  section?: boolean;
  canManage?: boolean;
  technical?: Record<string, unknown>;
  github?: Record<string, unknown>;
  canCreate?: boolean;
  existing?: boolean;
  fail?: boolean;
  tab?: string;
} = {}) {
  vi.clearAllMocks();
  useAuthStore.setState({
    token: 'demo',
    user: { role, sub: 'u', email: 'user@example.org' },
  });
  let linked = existing;
  vi.mocked(api.post).mockImplementation(async (path) => {
    if (path === endpoint) linked = true;
    return { data: pr };
  });
  vi.mocked(api.delete).mockImplementation(async (path) => {
    if (path === endpoint + '/' + pr.id) linked = false;
    return { data: {} };
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/feature-flags')
      return { data: { 'github-chamado': enabled } };
    if (path === '/auth/me')
      return {
        data: { permissions: allowed ? ['MANAGE_JIRA_GITHUB_ISSUES'] : [] },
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
              { key: 'GITHUB', enabled: section },
            ],
          },
        },
      };
    if (path === '/tickets/t1/technical-deliveries')
      return {
        data: {
          canManage,
          canConfigure: true,
          organization: { id: 'o', name: 'Loja', acronym: 'abc' },
          types: [
            {
              id: 'java',
              name: 'Java',
              prefix: 'snk-java',
              aliases: [],
              active: true,
            },
            {
              id: 'old',
              name: 'Legado',
              prefix: 'snk-old',
              aliases: [],
              active: false,
            },
          ],
          deliveries: [],
          ...technical,
        },
      };
    if (path === endpoint) {
      if (fail) {
        fail = false;
        throw new Error('indisponível');
      }
      return {
        data: {
          canManage,
          canCreate,
          repositories: [repository],
          links: linked ? [pr] : [],
          ...github,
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
      <MemoryRouter initialEntries={['/tickets/t1?tab=' + tab]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Rede' });
  return userEvent.setup();
}
