import { refreshTicketIndicators } from './ticketIndicatorRefresh';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export type AppointmentType = 'AGENDA' | 'ABSENCE' | 'VACATION';

export interface Appointment {
  id: string;
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  type: AppointmentType;
  userId: string;
  user?: { id: string; name: string; email: string };
  organizationId?: string | null;
  organization?: { id: string; name: string } | null;
  ticketId?: string | null;
  ignoresWorklogRule?: boolean;
  ticket?: {
    id: string;
    protocol: string;
    title: string;
    description?: string;
    status?: string;
    requester?: { id: string; name: string; email: string };
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentFilters {
  ticketId?: string;
  startTime?: string;
  endTime?: string;
  userId?: string;
  organizationId?: string;
  type?: AppointmentType;
}

export interface CreateAppointmentInput {
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  type?: AppointmentType;
  userId?: string;
  organizationId?: string;
  ticketId?: string;
  ignoresWorklogRule?: boolean;
}

export interface UpdateAppointmentInput extends Partial<CreateAppointmentInput> {
  id: string;
}

export function useAppointments(
  filters: AppointmentFilters = {},
  enabled = true,
) {
  const queryClient = useQueryClient();

  const query = useQuery({
    enabled,
    queryKey: ['appointments', filters],
    queryFn: async () => {
      const { data } = await api.get<Appointment[]>('/appointments', {
        params: filters,
      });
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (input: CreateAppointmentInput) => {
      const { data } = await api.post<Appointment>('/appointments', input);
      return data;
    },
    onSuccess: () => {
      void refreshTicketIndicators(queryClient);
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...patch }: UpdateAppointmentInput) => {
      const { data } = await api.patch<Appointment>(
        `/appointments/${id}`,
        patch,
      );
      return data;
    },
    onSuccess: () => {
      void refreshTicketIndicators(queryClient);
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/appointments/${id}`);
    },
    onSuccess: () => {
      void refreshTicketIndicators(queryClient);
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  return {
    // Defensive: never let a malformed/non-array response (proxy error page,
    // unexpected payload shape) crash every .filter()/.map() call downstream.
    appointments: Array.isArray(query.data) ? query.data : [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    createMutation,
    updateMutation,
    removeMutation,
  };
}
