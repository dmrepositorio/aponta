// Mudança de status e de estágio ao soltar um card, com atualização otimista (issue 668). Saiu do
// `TicketKanban` no mesmo lugar da ordem dos hooks.
import { useMutation, type QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Ticket, TicketStatus, TicketsPage } from '../../hooks/useTickets';
import { extractErrorMessage } from './ticketKanbanStageRules';

export function useTicketKanbanMoveMutations({
  queryClient,
  setDropError,
}: {
  queryClient: QueryClient;
  setDropError: (message: string | null) => void;
}) {
  const { mutate: mutateStatus } = useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: TicketStatus;
    }) => {
      const { data } = await api.patch<Ticket>(`/tickets/${id}/status`, {
        status,
      });
      return data;
    },
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['tickets'] });
      const previousQueries = queryClient.getQueriesData<TicketsPage>({
        queryKey: ['tickets'],
      });
      queryClient.setQueriesData<TicketsPage>(
        { queryKey: ['tickets'] },
        (old) => {
          if (!Array.isArray(old?.data)) return old;
          return {
            ...old,
            data: old.data.map((t) => (t.id === id ? { ...t, status } : t)),
          };
        },
      );
      return { previousQueries };
    },
    onError: (err, _vars, context) => {
      context?.previousQueries?.forEach(([key, value]) => {
        queryClient.setQueryData(key, value);
      });
      setDropError(extractErrorMessage(err));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  const { mutate: mutateStage } = useMutation({
    mutationFn: async ({ id, stageId }: { id: string; stageId: string }) => {
      const { data } = await api.patch<Ticket>(`/tickets/${id}/stage`, {
        stageId,
      });
      return data;
    },
    onMutate: async ({ id, stageId }) => {
      await queryClient.cancelQueries({ queryKey: ['tickets'] });
      const previousQueries = queryClient.getQueriesData<TicketsPage>({
        queryKey: ['tickets'],
      });
      queryClient.setQueriesData<TicketsPage>(
        { queryKey: ['tickets'] },
        (old) => {
          if (!Array.isArray(old?.data)) return old;
          return {
            ...old,
            data: old.data.map((t) => (t.id === id ? { ...t, stageId } : t)),
          };
        },
      );
      return { previousQueries };
    },
    onError: (err, _vars, context) => {
      context?.previousQueries?.forEach(([key, value]) => {
        queryClient.setQueryData(key, value);
      });
      setDropError(extractErrorMessage(err));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  return { mutateStatus, mutateStage };
}
