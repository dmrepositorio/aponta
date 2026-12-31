import { useAppointments } from './useAppointments';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, act, cleanup } from '@testing-library/react';
import { expect, it, afterEach, vi } from 'vitest';
import { useDeleteWorklog } from './useWorklogs';
import { useDecideWorklogApproval } from './useWorklogApprovals';

vi.mock('../lib/api', () => ({
  api: { delete: async () => ({}), post: async () => ({}) },
}));
afterEach(cleanup);
function cachedPage() {
  const client = new QueryClient();
  const page = ['tickets', { includeIndicators: 'true', page: 2, limit: 20 }];
  const count = ['tickets', { limit: 1 }];
  client.setQueryData(page, { data: [] });
  client.setQueryData(count, { data: [] });
  return {
    client,
    check: () => {
      expect(client.getQueryState(page)?.isInvalidated).toBe(true);
      expect(client.getQueryState(count)?.isInvalidated).toBe(false);
    },
  };
}
it.each(['anulação', 'rejeição'])(
  'renova indicadores após %s sem reconsultar atalhos',
  async (action) => {
    const { client, check } = cachedPage();
    const { result } = renderHook(
      () => ({
        remove: useDeleteWorklog('t'),
        approve: useDecideWorklogApproval(),
      }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await act(async () => {
      if (action === 'anulação') await result.current.remove.mutateAsync('w');
      else
        await result.current.approve.mutateAsync({
          id: 'w',
          ticketId: 't',
          note: 'erro',
        });
    });
    check();
  },
);
it('atualiza a página após excluir uma agenda', async () => {
  const { client, check } = cachedPage();
  const { result } = renderHook(() => useAppointments({}, false), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await act(async () => {
    await result.current.removeMutation.mutateAsync('appointment');
  });
  check();
});
