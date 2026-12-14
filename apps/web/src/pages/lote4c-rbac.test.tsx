/**
 * Testes de caracterização do Lote 4c (#556).
 * Verificam que, com a flag isRbacPermissionOnly LIGADA, as 8 páginas usam
 * permissões granulares em vez de `role === 'ADMIN'` para decidir o acesso.
 *
 * Fase RED: cada teste deve FALHAR por asserção antes da implementação, porque
 * o código ainda usa `user?.role === 'ADMIN'` ou `role === 'ADMIN'`.
 *
 * Fase GREEN: após as substituições, todos passam.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { VaultPage } from './VaultPage';
import { KnowledgePage } from './KnowledgePage';
import { OrganizationsPage } from './OrganizationsPage';
import { ServiceDesksPage } from './ServiceDesksPage';
import { SettingsPage } from './SettingsPage';
import { SchedulePage } from './SchedulePage';
import { ReportsPage } from './ReportsPage';
import { ContractsPage } from './ContractsPage';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Helpers compartilhados
// ---------------------------------------------------------------------------

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** Mock de /auth/me com flag ligada e lista vazia de permissões. */
function mockMeFlagOnSemPermissao(extras?: Record<string, unknown>) {
  return {
    id: 'u-1',
    isAdmin: true,
    isRbacPermissionOnly: true,
    permissions: [],
    canViewTicketValues: true,
    canEditWorklogStartTime: false,
    canReleaseWorklogWithoutSchedule: false,
    canReleaseWorklogs: false,
    canDeleteTickets: false,
    ...extras,
  };
}

/** Mock de /auth/me com flag DESLIGADA (retrocompatibilidade). */
function mockMeFlagOff(extras?: Record<string, unknown>) {
  return {
    id: 'u-1',
    isAdmin: true,
    isRbacPermissionOnly: false,
    permissions: [],
    canViewTicketValues: true,
    canEditWorklogStartTime: false,
    canReleaseWorklogWithoutSchedule: false,
    canReleaseWorklogs: false,
    canDeleteTickets: false,
    ...extras,
  };
}

function loginAsAdmin() {
  useAuthStore.setState({
    token: 'fake-token',
    user: { sub: 'u-1', email: 'admin@aponta.com', role: 'ADMIN' },
  });
}

// ---------------------------------------------------------------------------
// 1. VaultPage — MANAGE_PASSWORD_VAULT
// ---------------------------------------------------------------------------

describe('VaultPage — Lote 4c RBAC', () => {
  const folders = [
    {
      id: 'f1',
      name: 'Servidores',
      organizationId: 'org-1',
      credentialCount: 0,
      createdAt: '',
      updatedAt: '',
    },
  ];
  const credentialsResp = {
    data: [],
    meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
  };

  function mockVaultApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url === '/vault/folders') return Promise.resolve({ data: folders });
      if (url === '/vault/credentials')
        return Promise.resolve({ data: credentialsResp });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/vault']}>
          <Routes>
            <Route path="/vault" element={<VaultPage />} />
            <Route path="/vault/audit" element={<div>Auditoria</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('VAULT-RBAC-01: com flag ON e sem MANAGE_PASSWORD_VAULT, ADMIN não vê o botão Auditoria', async () => {
    loginAsAdmin();
    mockVaultApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /auditoria/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it('VAULT-RBAC-02: com flag OFF, ADMIN continua vendo o botão Auditoria (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockVaultApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /auditoria/i }),
      ).toBeInTheDocument(),
    );
  });

  it('VAULT-RBAC-03: com flag ON e COM MANAGE_PASSWORD_VAULT, ADMIN vê o botão Auditoria', async () => {
    loginAsAdmin();
    mockVaultApiGet(
      mockMeFlagOnSemPermissao({ permissions: ['MANAGE_PASSWORD_VAULT'] }),
    );
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /auditoria/i }),
      ).toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// 2. KnowledgePage — MANAGE_KNOWLEDGE_BASE
// ---------------------------------------------------------------------------

describe('KnowledgePage — Lote 4c RBAC', () => {
  const folders = [
    {
      id: 'folder-1',
      name: 'Suporte',
      description: 'Artigos de suporte',
      icon: '📄',
      _count: { articles: 1 },
    },
  ];
  const articles = [
    {
      id: 'article-1',
      title: 'Como abrir chamado',
      content: 'Clique em Novo...',
      visibility: 'PUBLIC',
      tags: [],
      author: { id: 'u-1', name: 'Admin' },
      updatedAt: '2026-01-10T10:00:00.000Z',
      attachments: [],
    },
  ];

  function mockKnowledgeApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url.startsWith('/knowledge-folders'))
        return Promise.resolve({ data: folders });
      if (url.startsWith('/articles'))
        return Promise.resolve({ data: articles });
      if (url.startsWith('/organizations'))
        return Promise.resolve({ data: [] });
      if (url.startsWith('/service-catalog-items'))
        return Promise.resolve({ data: [] });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/knowledge']}>
          <Routes>
            <Route path="/knowledge" element={<KnowledgePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  async function openFolder() {
    await waitFor(() =>
      expect(screen.getByText('Suporte')).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByText('Suporte'));
    await waitFor(() =>
      expect(screen.getByText('Como abrir chamado')).toBeInTheDocument(),
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
    window.scrollTo = vi.fn();
  });

  it('KNOW-RBAC-01: com flag ON e sem MANAGE_KNOWLEDGE_BASE, ADMIN não vê botão Excluir no artigo', async () => {
    loginAsAdmin();
    mockKnowledgeApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await openFolder();

    expect(
      screen.queryByRole('button', { name: /excluir/i }),
    ).not.toBeInTheDocument();
  });

  it('KNOW-RBAC-02: com flag OFF, ADMIN continua vendo botão Excluir (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockKnowledgeApiGet(mockMeFlagOff());
    renderPage();

    await openFolder();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /excluir/i }),
      ).toBeInTheDocument(),
    );
  });

  // AC-08: canAuthor também deve seguir a flag
  it('KNOW-RBAC-03: com flag ON e sem MANAGE_KNOWLEDGE_BASE, ADMIN não vê botão Novo artigo', async () => {
    loginAsAdmin();
    mockKnowledgeApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Suporte')).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByText('Suporte'));

    await waitFor(() =>
      expect(screen.getByText('Como abrir chamado')).toBeInTheDocument(),
    );

    expect(
      screen.queryByRole('button', { name: /novo artigo/i }),
    ).not.toBeInTheDocument();
  });

  it('KNOW-RBAC-04: com flag ON e COM MANAGE_KNOWLEDGE_BASE, ADMIN vê botão Novo artigo', async () => {
    loginAsAdmin();
    mockKnowledgeApiGet(
      mockMeFlagOnSemPermissao({ permissions: ['MANAGE_KNOWLEDGE_BASE'] }),
    );
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Suporte')).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByText('Suporte'));

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /novo artigo/i }),
      ).toBeInTheDocument(),
    );
  });

  it('KNOW-RBAC-05: com flag OFF e role AGENT, usuário vê botão Novo artigo (retrocompatibilidade)', async () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-2', email: 'agent@aponta.com', role: 'AGENT' },
    });
    mockKnowledgeApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Suporte')).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByText('Suporte'));

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /novo artigo/i }),
      ).toBeInTheDocument(),
    );
  });

  it('KNOW-RBAC-06: com flag OFF e role CLIENT, usuário não vê botão Novo artigo (retrocompatibilidade)', async () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-3', email: 'client@aponta.com', role: 'CLIENT' },
    });
    mockKnowledgeApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Suporte')).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByText('Suporte'));

    await waitFor(() =>
      expect(screen.getByText('Como abrir chamado')).toBeInTheDocument(),
    );

    expect(
      screen.queryByRole('button', { name: /novo artigo/i }),
    ).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 3. OrganizationsPage — MANAGE_CLIENTS_AND_RESOURCE_GROUPS
// ---------------------------------------------------------------------------

describe('OrganizationsPage — Lote 4c RBAC', () => {
  function mockOrgApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url === '/organizations') return Promise.resolve({ data: [] });
      if (url === '/users') return Promise.resolve({ data: [] });
      if (url === '/service-desks') return Promise.resolve({ data: [] });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/organizations']}>
          <Routes>
            <Route path="/organizations" element={<OrganizationsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('ORG-RBAC-01: com flag ON e sem MANAGE_CLIENTS_AND_RESOURCE_GROUPS, ADMIN vê mensagem de acesso restrito', async () => {
    loginAsAdmin();
    mockOrgApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByText(/somente administradores podem gerenciar empresas/i),
      ).toBeInTheDocument(),
    );
  });

  it('ORG-RBAC-02: com flag OFF, ADMIN acessa a página completa (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockOrgApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(
        screen.queryByText(/somente administradores podem gerenciar empresas/i),
      ).not.toBeInTheDocument(),
    );
  });

  it('ORG-RBAC-03: com flag ON e COM MANAGE_CLIENTS_AND_RESOURCE_GROUPS, acessa a página completa', async () => {
    loginAsAdmin();
    mockOrgApiGet(
      mockMeFlagOnSemPermissao({
        permissions: ['MANAGE_CLIENTS_AND_RESOURCE_GROUPS'],
      }),
    );
    renderPage();

    await waitFor(() =>
      expect(
        screen.queryByText(/somente administradores podem gerenciar empresas/i),
      ).not.toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// 4. ServiceDesksPage — MANAGE_SERVICE_DESKS
// ---------------------------------------------------------------------------

describe('ServiceDesksPage — Lote 4c RBAC', () => {
  function mockSdApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url === '/service-desks') return Promise.resolve({ data: [] });
      if (url === '/users/agents') return Promise.resolve({ data: [] });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/service-desks']}>
          <Routes>
            <Route path="/service-desks" element={<ServiceDesksPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('SD-RBAC-01: com flag ON e sem MANAGE_SERVICE_DESKS, ADMIN vê mensagem de acesso restrito', async () => {
    loginAsAdmin();
    mockSdApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/acesso restrito/i)).toBeInTheDocument(),
    );
  });

  it('SD-RBAC-02: com flag OFF, ADMIN acessa a página completa (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockSdApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(screen.queryByText(/acesso restrito/i)).not.toBeInTheDocument(),
    );
  });

  it('SD-RBAC-03: com flag ON e COM MANAGE_SERVICE_DESKS, acessa a página completa', async () => {
    loginAsAdmin();
    mockSdApiGet(
      mockMeFlagOnSemPermissao({ permissions: ['MANAGE_SERVICE_DESKS'] }),
    );
    renderPage();

    await waitFor(() =>
      expect(screen.queryByText(/acesso restrito/i)).not.toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// 5. SettingsPage — MANAGE_SERVICE_DESKS para link Mesa
// ---------------------------------------------------------------------------

describe('SettingsPage — Lote 4c RBAC (link Mesa)', () => {
  function mockSettingsApiGet(meData: object) {
    vi.mocked(api.get).mockResolvedValue({ data: meData });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('SET-RBAC-01: com flag ON e sem MANAGE_SERVICE_DESKS, ADMIN não vê o link Mesa', async () => {
    loginAsAdmin();
    mockSettingsApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(
        screen.queryByRole('link', { name: /^mesa$/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it('SET-RBAC-02: com flag OFF, ADMIN vê o link Mesa (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockSettingsApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('link', { name: /^mesa$/i })).toBeInTheDocument(),
    );
  });

  it('SET-RBAC-03: com flag ON e COM MANAGE_SERVICE_DESKS, ADMIN vê o link Mesa', async () => {
    loginAsAdmin();
    mockSettingsApiGet(
      mockMeFlagOnSemPermissao({ permissions: ['MANAGE_SERVICE_DESKS'] }),
    );
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('link', { name: /^mesa$/i })).toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// 6. SchedulePage — MANAGE_SERVICE_DESKS para query de agentes
// ---------------------------------------------------------------------------

describe('SchedulePage — Lote 4c RBAC (query agentes)', () => {
  function mockScheduleApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url === '/appointments') return Promise.resolve({ data: [] });
      if (String(url).startsWith('/appointments'))
        return Promise.resolve({ data: [] });
      if (url === '/users/agents')
        return Promise.resolve({ data: [{ id: 'ag-1', name: 'Agente A' }] });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/schedule']}>
          <Routes>
            <Route path="/schedule" element={<SchedulePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('SCHED-RBAC-01: com flag ON e sem MANAGE_SERVICE_DESKS, ADMIN não dispara GET /users/agents', async () => {
    loginAsAdmin();
    mockScheduleApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    // Aguarda /auth/me ser consultado (prova que a query rodou)
    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    // Dá mais um tick para a query de agentes não aparecer
    await new Promise((r) => setTimeout(r, 50));

    expect(vi.mocked(api.get)).not.toHaveBeenCalledWith(
      '/users/agents',
      expect.anything(),
    );
    expect(vi.mocked(api.get)).not.toHaveBeenCalledWith('/users/agents');
  });

  it('SCHED-RBAC-02: com flag OFF, ADMIN dispara GET /users/agents (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockScheduleApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/users/agents'),
    );
  });

  // isAdmin controla visibilidade do seletor de atendente no ScheduleAttendantsCard
  it('SCHED-RBAC-03: com flag ON e sem MANAGE_SERVICE_DESKS, ADMIN não vê seletor de atendente', async () => {
    loginAsAdmin();
    mockScheduleApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );
    await new Promise((r) => setTimeout(r, 50));

    expect(
      screen.queryByRole('combobox', { name: /atendente/i }),
    ).not.toBeInTheDocument();
  });

  it('SCHED-RBAC-04: com flag OFF, ADMIN vê seletor de atendente (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockScheduleApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/users/agents'),
    );

    expect(
      screen.getByRole('combobox', { name: /atendente/i }),
    ).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 7. ReportsPage — VIEW_ADMIN_REPORTS / VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT
// ---------------------------------------------------------------------------

describe('ReportsPage — Lote 4c RBAC', () => {
  function mockReportsApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url === '/reports/workload') return Promise.resolve({ data: [] });
      if (url === '/reports/billing') return Promise.resolve({ data: [] });
      if (url === '/contracts') return Promise.resolve({ data: [] });
      if (
        url === '/reports/commercial' ||
        url === '/contracts/cost-rates' ||
        url === '/users/agents'
      )
        return Promise.resolve({ data: [] });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/reports']}>
          <Routes>
            <Route path="/reports" element={<ReportsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('REP-RBAC-01: com flag ON e sem VIEW_ADMIN_REPORTS/VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT, ADMIN não vê aba Faturamento Base', async () => {
    loginAsAdmin();
    mockReportsApiGet(mockMeFlagOnSemPermissao({ canViewTicketValues: true }));
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /carga de trabalho/i }),
      ).toBeInTheDocument(),
    );

    expect(
      screen.queryByRole('tab', { name: /faturamento base/i }),
    ).not.toBeInTheDocument();
  });

  it('REP-RBAC-02: com flag ON e sem VIEW_ADMIN_REPORTS, ADMIN não vê aba Resultado gerencial', async () => {
    loginAsAdmin();
    mockReportsApiGet(mockMeFlagOnSemPermissao({ canViewTicketValues: true }));
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /carga de trabalho/i }),
      ).toBeInTheDocument(),
    );

    expect(
      screen.queryByRole('tab', { name: /resultado gerencial/i }),
    ).not.toBeInTheDocument();
  });

  it('REP-RBAC-03: com flag OFF, ADMIN vê aba Resultado gerencial (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockReportsApiGet(mockMeFlagOff({ canViewTicketValues: true }));
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /resultado gerencial/i }),
      ).toBeInTheDocument(),
    );
  });

  it('REP-RBAC-04: com flag ON e COM VIEW_ADMIN_REPORTS, ADMIN vê aba Resultado gerencial', async () => {
    loginAsAdmin();
    mockReportsApiGet(
      mockMeFlagOnSemPermissao({
        canViewTicketValues: true,
        permissions: ['VIEW_ADMIN_REPORTS'],
      }),
    );
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /resultado gerencial/i }),
      ).toBeInTheDocument(),
    );
  });

  it('REP-RBAC-05: com flag ON e COM VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT, ADMIN vê aba Faturamento Base', async () => {
    loginAsAdmin();
    mockReportsApiGet(
      mockMeFlagOnSemPermissao({
        canViewTicketValues: true,
        permissions: ['VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT'],
      }),
    );
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /faturamento base/i }),
      ).toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// 8. ContractsPage — VIEW_CONTRACTS_ADMIN / VIEW_CONTRACTS_CLIENT
// ---------------------------------------------------------------------------

describe('ContractsPage — Lote 4c RBAC', () => {
  const contracts = [
    {
      id: 'c1',
      organizationId: 'org-1',
      organization: { name: 'Empresa A' },
      type: 'HOURS_LIMIT',
      active: true,
      monthlyValue: 5000,
      hoursLimit: 40,
      createdAt: '2025-01-01T00:00:00.000Z',
    },
  ];

  function mockContractsApiGet(meData: object) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url === '/contracts') return Promise.resolve({ data: contracts });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  function renderPage() {
    return render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/contracts']}>
          <Routes>
            <Route path="/contracts" element={<ContractsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
    localStorage.clear();
  });

  it('CON-RBAC-01: com flag ON e sem VIEW_CONTRACTS_ADMIN, ADMIN não vê botão Incluir contrato', async () => {
    loginAsAdmin();
    mockContractsApiGet(mockMeFlagOnSemPermissao());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/contratos/i)).toBeInTheDocument(),
    );

    expect(
      screen.queryByRole('button', { name: /novo contrato/i }),
    ).not.toBeInTheDocument();
  });

  it('CON-RBAC-02: com flag OFF, ADMIN vê botão Incluir contrato (retrocompatibilidade)', async () => {
    loginAsAdmin();
    mockContractsApiGet(mockMeFlagOff());
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /novo contrato/i }),
      ).toBeInTheDocument(),
    );
  });

  it('CON-RBAC-03: com flag ON e COM VIEW_CONTRACTS_ADMIN, ADMIN vê botão Incluir contrato', async () => {
    loginAsAdmin();
    mockContractsApiGet(
      mockMeFlagOnSemPermissao({ permissions: ['VIEW_CONTRACTS_ADMIN'] }),
    );
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /novo contrato/i }),
      ).toBeInTheDocument(),
    );
  });
});
