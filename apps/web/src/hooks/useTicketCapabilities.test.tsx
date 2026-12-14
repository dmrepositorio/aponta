import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTicketCapabilities } from './useTicketCapabilities';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
  },
}));

function renderWithQuery(hook: () => unknown) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

function mockMe(data: {
  isAdmin: boolean;
  permissions: string[];
  isRbacPermissionOnly?: boolean;
}) {
  vi.mocked(api.get).mockResolvedValue({ data: { id: 'u-1', ...data } });
}

describe('useTicketCapabilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      token: 'tok',
      user: { sub: 'u-1', email: 'u@aponta.com', role: 'ADMIN' },
    });
  });

  describe('canSeeValuation — flag desligada (comportamento atual)', () => {
    it('ADMIN sem LAUNCH_WORKLOG_GUARANTEE pode ver valorização (bypass de role)', async () => {
      mockMe({ isAdmin: true, permissions: [] });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canSeeValuation,
        ).toBe(true),
      );
    });

    it('AGENT com LAUNCH_WORKLOG_GUARANTEE pode ver valorização', async () => {
      useAuthStore.setState({
        token: 'tok',
        user: { sub: 'u-2', email: 'agent@aponta.com', role: 'AGENT' },
      });
      mockMe({ isAdmin: false, permissions: ['LAUNCH_WORKLOG_GUARANTEE'] });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canSeeValuation,
        ).toBe(true),
      );
    });

    it('AGENT sem LAUNCH_WORKLOG_GUARANTEE não pode ver valorização', async () => {
      useAuthStore.setState({
        token: 'tok',
        user: { sub: 'u-2', email: 'agent@aponta.com', role: 'AGENT' },
      });
      mockMe({ isAdmin: false, permissions: [] });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canSeeValuation,
        ).toBe(false),
      );
    });
  });

  describe('canSeeValuation — flag ligada (apenas permissão)', () => {
    it('ADMIN sem LAUNCH_WORKLOG_GUARANTEE NÃO pode ver valorização', async () => {
      mockMe({
        isAdmin: true,
        isRbacPermissionOnly: true,
        permissions: [],
      });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canSeeValuation,
        ).toBe(false),
      );
    });

    it('ADMIN com LAUNCH_WORKLOG_GUARANTEE pode ver valorização', async () => {
      mockMe({
        isAdmin: true,
        isRbacPermissionOnly: true,
        permissions: ['LAUNCH_WORKLOG_GUARANTEE'],
      });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canSeeValuation,
        ).toBe(true),
      );
    });
  });

  describe('canLaunchOnBehalf — flag desligada', () => {
    it('ADMIN pode lançar em nome de outro (bypass de role)', async () => {
      mockMe({ isAdmin: true, permissions: [] });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canLaunchOnBehalf,
        ).toBe(true),
      );
    });

    it('AGENT com LAUNCH_WORKLOG_ON_BEHALF pode lançar em nome de outro', async () => {
      useAuthStore.setState({
        token: 'tok',
        user: { sub: 'u-2', email: 'agent@aponta.com', role: 'AGENT' },
      });
      mockMe({ isAdmin: false, permissions: ['LAUNCH_WORKLOG_ON_BEHALF'] });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canLaunchOnBehalf,
        ).toBe(true),
      );
    });

    it('AGENT sem LAUNCH_WORKLOG_ON_BEHALF não pode lançar em nome de outro', async () => {
      useAuthStore.setState({
        token: 'tok',
        user: { sub: 'u-2', email: 'agent@aponta.com', role: 'AGENT' },
      });
      mockMe({ isAdmin: false, permissions: [] });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canLaunchOnBehalf,
        ).toBe(false),
      );
    });
  });

  describe('canLaunchOnBehalf — flag ligada', () => {
    it('ADMIN sem LAUNCH_WORKLOG_ON_BEHALF NÃO pode lançar em nome de outro', async () => {
      mockMe({
        isAdmin: true,
        isRbacPermissionOnly: true,
        permissions: [],
      });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canLaunchOnBehalf,
        ).toBe(false),
      );
    });

    it('ADMIN com LAUNCH_WORKLOG_ON_BEHALF pode lançar em nome de outro', async () => {
      mockMe({
        isAdmin: true,
        isRbacPermissionOnly: true,
        permissions: ['LAUNCH_WORKLOG_ON_BEHALF'],
      });
      const { result } = renderWithQuery(() => useTicketCapabilities());
      await waitFor(() =>
        expect(
          (result.current as ReturnType<typeof useTicketCapabilities>)
            .canLaunchOnBehalf,
        ).toBe(true),
      );
    });
  });

  it('retorna false para ambas as capacidades enquanto /auth/me carrega', () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => undefined));
    const { result } = renderWithQuery(() => useTicketCapabilities());
    const caps = result.current as ReturnType<typeof useTicketCapabilities>;
    expect(caps.canSeeValuation).toBe(false);
    expect(caps.canLaunchOnBehalf).toBe(false);
  });
});
