import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { RequireAnyPermission } from './RequireAnyPermission';

vi.mock('../lib/api', () => ({ api: { get: vi.fn() } }));

function renderGuard(
  permissions: string[],
  me: {
    isAdmin: boolean;
    isRbacPermissionOnly: boolean;
    permissions: string[];
  },
) {
  useAuthStore.setState({
    token: 'fake-token',
    user: {
      sub: 'u-1',
      email: 'u@aponta.test',
      role: me.isAdmin ? 'ADMIN' : 'AGENT',
    },
  });
  vi.mocked(api.get).mockResolvedValue({
    data: { id: 'u-1', canReleaseWorklogs: false, ...me },
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RequireAnyPermission permissions={permissions} title="Área">
        <span>conteúdo</span>
      </RequireAnyPermission>
    </QueryClientProvider>,
  );
}

describe('RequireAnyPermission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('mostra o carregando enquanto /auth/me não responde', () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'u@aponta.test', role: 'AGENT' },
    });
    vi.mocked(api.get).mockReturnValue(new Promise(() => {}));
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <RequireAnyPermission
          permissions={['VIEW_PASSWORD_VAULT']}
          title="Cofre"
        >
          <span>conteúdo</span>
        </RequireAnyPermission>
      </QueryClientProvider>,
    );
    expect(screen.getByText(/carregando/i)).toBeInTheDocument();
  });

  it('flag OFF: ADMIN sem nenhuma permissão da lista passa (bypass)', async () => {
    renderGuard(['VIEW_PASSWORD_VAULT'], {
      isAdmin: true,
      isRbacPermissionOnly: false,
      permissions: [],
    });
    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
  });

  it('flag OFF: não-admin com uma das permissões passa', async () => {
    renderGuard(['VIEW_CONTRACTS_ADMIN', 'VIEW_CONTRACTS_CLIENT'], {
      isAdmin: false,
      isRbacPermissionOnly: false,
      permissions: ['VIEW_CONTRACTS_CLIENT'],
    });
    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
  });

  it('flag OFF: não-admin sem nenhuma das permissões vê "Sem acesso"', async () => {
    renderGuard(['VIEW_CONTRACTS_ADMIN', 'VIEW_CONTRACTS_CLIENT'], {
      isAdmin: false,
      isRbacPermissionOnly: false,
      permissions: [],
    });
    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });

  it('flag ON: ADMIN sem nenhuma permissão da lista vê "Sem acesso"', async () => {
    renderGuard(['VIEW_PASSWORD_VAULT'], {
      isAdmin: true,
      isRbacPermissionOnly: true,
      permissions: [],
    });
    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });

  it('flag ON: ADMIN com uma das permissões passa', async () => {
    renderGuard(['VIEW_CONTRACTS_ADMIN', 'VIEW_CONTRACTS_CLIENT'], {
      isAdmin: true,
      isRbacPermissionOnly: true,
      permissions: ['VIEW_CONTRACTS_ADMIN'],
    });
    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
  });

  it('flag ON: não-admin com uma das permissões passa', async () => {
    renderGuard(
      ['VIEW_AGENT_REPORTS', 'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT'],
      {
        isAdmin: false,
        isRbacPermissionOnly: true,
        permissions: ['VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT'],
      },
    );
    expect(await screen.findByText('conteúdo')).toBeInTheDocument();
  });

  it('flag ON: não-admin sem nenhuma permissão vê "Sem acesso"', async () => {
    renderGuard(
      ['VIEW_AGENT_REPORTS', 'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT'],
      {
        isAdmin: false,
        isRbacPermissionOnly: true,
        permissions: [],
      },
    );
    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
  });

  it('lista vazia de permissions sempre bloqueia', async () => {
    renderGuard([], {
      isAdmin: false,
      isRbacPermissionOnly: false,
      permissions: ['VIEW_PASSWORD_VAULT'],
    });
    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
  });
});
