import { refreshTicketIndicators } from './ticketIndicatorRefresh';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { ActivityTimer } from './useActivityTimer';
import { useAuthStore } from '../stores/authStore';
import { useFeatureFlag } from './useFeatureFlag';

export interface EstimateRevision {
  minutes: number;
  previousMinutes: number | null;
  reason: string | null;
  authorName: string;
  createdAt: string;
  previousDeadline: string | null;
  resolveDeadline: string | null;
}

export interface TechnicalEstimate {
  minutes: number | null;
  canCreate: boolean;
  canRevise: boolean;
  consumedMinutes: number;
  pendingMinutes: number;
  startedAt: string | null;
  resolveDeadline: string | null;
  history: EstimateRevision[];
}

interface EstimateInput {
  minutes: number;
  reason?: string;
}

export function useTechnicalEstimate(
  ticketId: string,
  showWorklogs: () => void,
) {
  const enabled = useFeatureFlag('technical-estimates') && !!ticketId;
  const actorId = useAuthStore((state) => state.user?.sub);
  const client = useQueryClient();
  const route = `/tickets/${ticketId}/technical-estimate`;
  const [editingId, setEditingId] = useState<string>();
  const estimate = useQuery({
    queryKey: ['tickets', ticketId, 'technical-estimate', actorId],
    queryFn: async () => (await api.get<TechnicalEstimate>(route)).data,
    enabled,
    retry: false,
  });

  const change = useMutation({
    mutationFn: (input: EstimateInput) =>
      api.post(
        input.reason === undefined ? route : route + '/revisions',
        input,
      ),
    onSuccess: async () => {
      setEditingId(undefined);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['tickets', ticketId] }),
        refreshTicketIndicators(client),
      ]);
    },
    // Uma gravação concorrente pode retirar a permissão para a primeira estimativa.
    onError: () => {
      void estimate.refetch();
    },
  });

  function edit() {
    change.reset();
    setEditingId(ticketId);
  }

  async function allowFirstEntry() {
    if (!enabled) return true;
    // Compartilha a consulta em curso para não perder o clique em redes lentas.
    const result = estimate.isPending
      ? await estimate.refetch({ cancelRefetch: false })
      : estimate;
    if (!result.isError && result.data?.minutes) return true;
    showWorklogs();
    if (!result.isError && result.data?.canCreate) edit();
    return false;
  }

  return {
    enabled,
    hoursInEstimate: enabled && estimate.isSuccess && !!estimate.data.minutes,
    estimate,
    change,
    editing: editingId === ticketId,
    edit,
    close: () => setEditingId(undefined),
    allowFirstEntry,
    // Um cronômetro já aberto deve continuar permitindo parada, pausa e cancelamento.
    guardTimer: (timer: ActivityTimer): ActivityTimer => ({
      ...timer,
      handleStartTimer: async (contractId) => {
        if (await allowFirstEntry()) await timer.handleStartTimer(contractId);
      },
    }),
  };
}

export type EstimateControls = ReturnType<typeof useTechnicalEstimate>;
