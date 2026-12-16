/**
 * Lote 4e (issue 558): testes RED para useTicketFilterNames e AppointmentModal.
 *
 * canListDirectories / showOrganizationFilter passam a usar isClientPortalUser
 * do useTicketCapabilities (flag OFF: CLIENT||CLIENT_MASTER; flag ON: ACCESS_CLIENT_PORTAL).
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { useTicketFilterNames } from './useTicketFilterNames';

vi.mock('../lib/api', () => ({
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

function loginAs(
  role: 'ADMIN' | 'AGENT' | 'AGENT_MASTER' | 'CLIENT' | 'CLIENT_MASTER',
) {
  useAuthStore.setState({
    token: 'tok',
    user: { sub: 'u-1', email: 'u@aponta.com', role },
  });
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

// ---------------------------------------------------------------------------
// 1. useTicketFilterNames — canListDirectories por isClientPortalUser
// ---------------------------------------------------------------------------

describe('useTicketFilterNames — Lote 4e RBAC (isClientPortalUser)', () => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={makeQC()}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('TFN-RBAC-01: flag ON, CLIENT com ACCESS_CLIENT_PORTAL não consulta organizations nem agents', async () => {
    loginAs('CLIENT');
    mockMe({
      isRbacPermissionOnly: true,
      permissions: ['ACCESS_CLIENT_PORTAL'],
    });

    renderHook(
      () =>
        useTicketFilterNames({
          organizationId: 'org-1',
          agentId: 'agent-1',
        }),
      { wrapper },
    );

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(vi.mocked(api.get)).not.toHaveBeenCalledWith('/organizations');
    expect(vi.mocked(api.get)).not.toHaveBeenCalledWith('/users/agents');
  });

  it('TFN-RBAC-02: flag ON, AGENT sem ACCESS_CLIENT_PORTAL consulta organizations e agents', async () => {
    loginAs('AGENT');
    // sobrescreve mockMe: AGENT + flag ON + sem ACCESS_CLIENT_PORTAL
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: {
            id: 'u-1',
            isAdmin: false,
            isRbacPermissionOnly: true,
            permissions: [],
            canReleaseWorklogs: false,
          },
        });
      return Promise.resolve({ data: [] });
    });

    renderHook(
      () =>
        useTicketFilterNames({
          organizationId: 'org-1',
          agentId: 'agent-1',
        }),
      { wrapper },
    );

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/organizations'),
    );
    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/users/agents'),
    );
  });

  it('TFN-RBAC-03: flag OFF, CLIENT_MASTER não consulta organizations nem agents (retrocompatibilidade)', async () => {
    loginAs('CLIENT_MASTER');
    mockMe({ isRbacPermissionOnly: false, permissions: [] });

    renderHook(
      () =>
        useTicketFilterNames({
          organizationId: 'org-1',
          agentId: 'agent-1',
        }),
      { wrapper },
    );

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/auth/me'),
    );

    expect(vi.mocked(api.get)).not.toHaveBeenCalledWith('/organizations');
    expect(vi.mocked(api.get)).not.toHaveBeenCalledWith('/users/agents');
  });

  it('TFN-RBAC-04: flag OFF, AGENT consulta organizations (retrocompatibilidade)', async () => {
    loginAs('AGENT');
    // sobrescreve: AGENT + flag OFF
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: {
            id: 'u-1',
            isAdmin: false,
            isRbacPermissionOnly: false,
            permissions: [],
            canReleaseWorklogs: false,
          },
        });
      return Promise.resolve({ data: [] });
    });

    renderHook(
      () =>
        useTicketFilterNames({
          organizationId: 'org-1',
          agentId: 'agent-1',
        }),
      { wrapper },
    );

    await waitFor(() =>
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/organizations'),
    );
  });
});
