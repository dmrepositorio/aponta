/**
 * Lote 4d (#557): testes de caracterização para componentes de chamados.
 * Fase RED: cada teste falha por asserção antes da implementação.
 * Fase GREEN: após adicionar os capabilities e substituir os role checks, todos passam.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { CommentForm } from './CommentForm';
import { TicketShortcuts } from './TicketShortcuts';
import { TicketAttachments } from './TicketAttachments';

vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

function makeQC() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function mockMe(overrides: Record<string, unknown> = {}) {
  vi.mocked(api.get).mockImplementation((url: string) => {
    if (url === '/auth/me')
      return Promise.resolve({
        data: {
          id: 'u-1',
          isAdmin: false,
          isRbacPermissionOnly: false,
          permissions: [],
          canReleaseWorklogs: false,
          canViewTicketValues: false,
          canEditWorklogStartTime: false,
          canReleaseWorklogWithoutSchedule: false,
          canDeleteTickets: false,
          ...overrides,
        },
      });
    return Promise.resolve({ data: [] });
  });
}

function loginAs(
  role: 'ADMIN' | 'AGENT' | 'AGENT_MASTER' | 'CLIENT' | 'CLIENT_MASTER',
) {
  useAuthStore.setState({
    token: 'tok',
    user: { sub: 'u-1', email: 'u@aponta.com', role },
  });
}

// ---------------------------------------------------------------------------
// 1. CommentForm — POST_INTERNAL_NOTES
// ---------------------------------------------------------------------------

describe('CommentForm — Lote 4d RBAC (POST_INTERNAL_NOTES)', () => {
  function renderForm() {
    return render(
      <QueryClientProvider client={makeQC()}>
        <MemoryRouter>
          <CommentForm ticketId="t-1" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('CF-RBAC-01: flag ON, ADMIN sem POST_INTERNAL_NOTES não vê o checkbox de nota interna', async () => {
    loginAs('ADMIN');
    mockMe({ isAdmin: true, isRbacPermissionOnly: true, permissions: [] });
    renderForm();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(
      screen.queryByRole('checkbox', { name: /nota interna/i }),
    ).not.toBeInTheDocument();
  });

  it('CF-RBAC-02: flag ON, ADMIN com POST_INTERNAL_NOTES vê o checkbox', async () => {
    loginAs('ADMIN');
    mockMe({
      isAdmin: true,
      isRbacPermissionOnly: true,
      permissions: ['POST_INTERNAL_NOTES'],
    });
    renderForm();

    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: /nota interna/i }),
      ).toBeInTheDocument(),
    );
  });

  it('CF-RBAC-03: flag OFF, AGENT ainda vê o checkbox (retrocompatibilidade)', async () => {
    loginAs('AGENT');
    mockMe({ isAdmin: false, isRbacPermissionOnly: false, permissions: [] });
    renderForm();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(
      screen.getByRole('checkbox', { name: /nota interna/i }),
    ).toBeInTheDocument();
  });

  it('CF-RBAC-04: flag OFF, CLIENT não vê o checkbox (retrocompatibilidade)', async () => {
    loginAs('CLIENT');
    mockMe({ isAdmin: false, isRbacPermissionOnly: false, permissions: [] });
    renderForm();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(
      screen.queryByRole('checkbox', { name: /nota interna/i }),
    ).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 2. TicketShortcuts — RELEASE_PENDING_APPROVAL_TICKETS + ACCESS_CLIENT_PORTAL
// ---------------------------------------------------------------------------

describe('TicketShortcuts — Lote 4d RBAC', () => {
  function renderShortcuts(extraProps: Record<string, unknown> = {}) {
    return render(
      <QueryClientProvider client={makeQC()}>
        <MemoryRouter>
          <TicketShortcuts onSelect={() => undefined} {...extraProps} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('SH-RBAC-01: flag ON, ADMIN sem RELEASE_PENDING_APPROVAL_TICKETS não vê botão Autorizações', async () => {
    loginAs('ADMIN');
    mockMe({ isAdmin: true, isRbacPermissionOnly: true, permissions: [] });
    renderShortcuts();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );
    await new Promise((r) => setTimeout(r, 50));

    expect(
      screen.queryByRole('button', { name: /autorizações/i }),
    ).not.toBeInTheDocument();
  });

  it('SH-RBAC-02: flag ON, ADMIN com RELEASE_PENDING_APPROVAL_TICKETS vê botão Autorizações', async () => {
    loginAs('ADMIN');
    mockMe({
      isAdmin: true,
      isRbacPermissionOnly: true,
      permissions: ['RELEASE_PENDING_APPROVAL_TICKETS'],
    });
    // Mock da query de contagem de autorizações
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: {
            id: 'u-1',
            isAdmin: true,
            isRbacPermissionOnly: true,
            permissions: ['RELEASE_PENDING_APPROVAL_TICKETS'],
            canReleaseWorklogs: false,
          },
        });
      return Promise.resolve({ data: { meta: { total: 0 } } });
    });
    renderShortcuts();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /autorizações/i }),
      ).toBeInTheDocument(),
    );
  });

  it('SH-RBAC-03: flag OFF, ADMIN vê botão Autorizações (retrocompatibilidade)', async () => {
    loginAs('ADMIN');
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: {
            id: 'u-1',
            isAdmin: true,
            isRbacPermissionOnly: false,
            permissions: [],
            canReleaseWorklogs: false,
          },
        });
      return Promise.resolve({ data: { meta: { total: 0 } } });
    });
    renderShortcuts();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /autorizações/i }),
      ).toBeInTheDocument(),
    );
  });

  it('SH-RBAC-04: flag ON, CLIENT com ACCESS_CLIENT_PORTAL não vê atalhos de atendimento (Meus, Não atendidos)', async () => {
    loginAs('CLIENT');
    mockMe({
      isAdmin: false,
      isRbacPermissionOnly: true,
      permissions: ['ACCESS_CLIENT_PORTAL'],
    });
    renderShortcuts();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(
      screen.queryByRole('button', { name: /meus/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /não atendidos/i }),
    ).not.toBeInTheDocument();
  });

  it('SH-RBAC-05: flag OFF, CLIENT não vê atalhos de atendimento (retrocompatibilidade)', async () => {
    loginAs('CLIENT');
    mockMe({ isAdmin: false, isRbacPermissionOnly: false, permissions: [] });
    renderShortcuts();

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(
      screen.queryByRole('button', { name: /meus/i }),
    ).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 3. TicketAttachments — REMOVE_TICKET_ATTACHMENTS
// ---------------------------------------------------------------------------

const attachment = {
  id: 'a-1',
  filename: 'doc.pdf',
  size: 1024,
  mimeType: 'application/pdf',
  createdAt: '2026-01-01T00:00:00.000Z',
  uploadedBy: { id: 'u-other', name: 'Outro Usuário' },
  url: '/files/doc.pdf',
};

describe('TicketAttachments — Lote 4d RBAC (REMOVE_TICKET_ATTACHMENTS)', () => {
  function renderAttachments() {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: (api.get as unknown as { _meData: object })._meData ?? {},
        });
      if (url.includes('/attachments'))
        return Promise.resolve({ data: [attachment] });
      return Promise.resolve({ data: [] });
    });
    return render(
      <QueryClientProvider client={makeQC()}>
        <MemoryRouter>
          <TicketAttachments ticketId="t-1" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  function withMe(data: object) {
    (vi.mocked(api.get) as unknown as { _meData: object })._meData = data;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('ATT-RBAC-01: flag ON, ADMIN sem REMOVE_TICKET_ATTACHMENTS não vê Remover em anexo de outro usuário', async () => {
    loginAs('ADMIN');
    const meData = {
      id: 'u-1',
      isAdmin: true,
      isRbacPermissionOnly: true,
      permissions: [],
      canReleaseWorklogs: false,
    };
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url.includes('/attachments'))
        return Promise.resolve({ data: [attachment] });
      return Promise.resolve({ data: [] });
    });

    render(
      <QueryClientProvider client={makeQC()}>
        <MemoryRouter>
          <TicketAttachments ticketId="t-1" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(screen.getByText('doc.pdf')).toBeInTheDocument(),
    );

    expect(
      screen.queryByRole('button', { name: /remover/i }),
    ).not.toBeInTheDocument();
  });

  it('ATT-RBAC-02: flag ON, AGENT com REMOVE_TICKET_ATTACHMENTS vê Remover em anexo de outro usuário', async () => {
    loginAs('AGENT');
    const meData = {
      id: 'u-1',
      isAdmin: false,
      isRbacPermissionOnly: true,
      permissions: ['REMOVE_TICKET_ATTACHMENTS'],
      canReleaseWorklogs: false,
    };
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url.includes('/attachments'))
        return Promise.resolve({ data: [attachment] });
      return Promise.resolve({ data: [] });
    });

    render(
      <QueryClientProvider client={makeQC()}>
        <MemoryRouter>
          <TicketAttachments ticketId="t-1" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /remover/i }),
      ).toBeInTheDocument(),
    );
  });

  it('ATT-RBAC-03: flag OFF, AGENT vê Remover em anexo de outro usuário (retrocompatibilidade)', async () => {
    loginAs('AGENT');
    const meData = {
      id: 'u-1',
      isAdmin: false,
      isRbacPermissionOnly: false,
      permissions: [],
      canReleaseWorklogs: false,
    };
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me') return Promise.resolve({ data: meData });
      if (url.includes('/attachments'))
        return Promise.resolve({ data: [attachment] });
      return Promise.resolve({ data: [] });
    });

    render(
      <QueryClientProvider client={makeQC()}>
        <MemoryRouter>
          <TicketAttachments ticketId="t-1" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /remover/i }),
      ).toBeInTheDocument(),
    );
  });
});
