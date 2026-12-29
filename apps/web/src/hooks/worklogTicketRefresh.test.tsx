import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  useCreatePreAppointment,
  useDeletePreAppointment,
  usePausePreAppointment,
  useResumePreAppointment,
  useStopPreAppointment,
} from './usePreAppointments';
import { useCreateWorklog, useDeleteWorklog } from './useWorklogs';
import { useDecideWorklogApproval } from './useWorklogApprovals';

vi.mock('../lib/api', () => ({
  api: {
    post: async () => ({ data: {} }),
    patch: async () => ({ data: {} }),
    delete: async () => ({ data: {} }),
  },
}));

function useTicketActions() {
  const start = useCreatePreAppointment('t1');
  const stop = useStopPreAppointment('t1');
  const pause = usePausePreAppointment('t1');
  const resume = useResumePreAppointment('t1');
  const cancel = useDeletePreAppointment('t1');
  const create = useCreateWorklog('t1');
  const remove = useDeleteWorklog('t1');
  const decide = useDecideWorklogApproval();
  const decision = { id: 'w1', ticketId: 't1' };
  return {
    iniciar: () => start.mutateAsync({}),
    parar: () => stop.mutateAsync({ id: 'p1' }),
    pausar: () => pause.mutateAsync('p1'),
    retomar: () => resume.mutateAsync('p1'),
    cancelar: () => cancel.mutateAsync('p1'),
    apontar: () =>
      create.mutateAsync({
        startTime: '2026-12-28T14:00:00Z',
        endTime: '2026-12-28T15:00:00Z',
        description: 'Apontamento manual',
      }),
    excluir: () => remove.mutateAsync('w1'),
    liberar: () => decide.mutateAsync(decision),
    negar: () => decide.mutateAsync({ ...decision, note: 'Duplicado' }),
  };
}

describe('#1064 atualização do chamado e da estimativa', () => {
  it.each([
    'iniciar',
    'parar',
    'pausar',
    'retomar',
    'cancelar',
    'apontar',
    'excluir',
    'liberar',
    'negar',
  ] as const)('invalida somente o chamado afetado ao %s', async (action) => {
    const client = new QueryClient();
    const ticket = ['tickets', 't1'];
    const estimate = [...ticket, 'technical-estimate', 'tech'];
    const other = ['tickets', 't2'];
    for (const key of [ticket, estimate, other]) client.setQueryData(key, {});
    const { result } = renderHook(useTicketActions, {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await result.current[action]();
    expect(client.getQueryState(estimate)?.isInvalidated).toBe(true);
    expect(client.getQueryState(ticket)?.isInvalidated).toBe(true);
    expect(client.getQueryState(other)?.isInvalidated).toBe(false);
  });
});
