/**
 * Testes de caracterização do Lote 4c (#556) — Parte A.
 * Páginas: VaultPage, KnowledgePage, OrganizationsPage, ServiceDesksPage.
 *
 * Fase RED: cada teste deve FALHAR por asserção antes da implementação.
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
// 1. VaultPage — gestão e auditoria independentes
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

  it('VAULT-RBAC-01: com flag ON e sem permissão de auditoria, ADMIN não vê o botão Auditoria', async () => {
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

  it('VAULT-RBAC-03: gestão isolada permite criar senha e não libera o atalho de auditoria', async () => {
    loginAsAdmin();
    mockVaultApiGet(
      mockMeFlagOnSemPermissao({
        permissions: ['VIEW_PASSWORD_VAULT', 'MANAGE_PASSWORD_VAULT'],
      }),
    );
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Nova senha' }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Auditoria' })).toBeNull();
  });
  it('VAULT-RBAC-04: leitura e auditoria permitem o atalho sem liberar a gestão', async () => {
    loginAsAdmin();
    mockVaultApiGet(
      mockMeFlagOnSemPermissao({
        permissions: ['VIEW_PASSWORD_VAULT', 'VIEW_PASSWORD_VAULT_AUDIT'],
      }),
    );
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Auditoria' }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Nova senha' })).toBeNull();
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
      if (url.startsWith('/me/screen-preferences'))
        return Promise.resolve({ data: {} });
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
