import { useMutation } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import type { UseFormReset } from 'react-hook-form';
import { api } from '../../lib/api';
import type { AgentGroupFormValues } from './organizationFormSchemas';

interface UseOrganizationDeskGroupMutationsOptions {
  queryClient: QueryClient;
  detailOrgId: string | null;
  setLinkDeskId: (deskId: string) => void;
  newGroupMemberIds: (string | number)[];
  setNewGroupMemberIds: (memberIds: (string | number)[]) => void;
  resetAgentGroupForm: UseFormReset<AgentGroupFormValues>;
  showOperationError: (err: unknown) => void;
}

export function useOrganizationDeskGroupMutations({
  queryClient,
  detailOrgId,
  setLinkDeskId,
  newGroupMemberIds,
  setNewGroupMemberIds,
  resetAgentGroupForm,
  showOperationError,
}: UseOrganizationDeskGroupMutationsOptions) {
  // Tiflux-parity (#57): aba "Mesas e grupos" — Mesa<->Cliente N:N.
  const linkDeskMutation = useMutation({
    mutationFn: async (deskId: string) => {
      await api.post(`/organizations/${detailOrgId}/service-desks/${deskId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      setLinkDeskId('');
    },
    onError: showOperationError,
  });

  const unlinkDeskMutation = useMutation({
    mutationFn: async (deskId: string) => {
      await api.delete(`/organizations/${detailOrgId}/service-desks/${deskId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  // Tiflux-parity (#57): Grupo de Atendentes — entidade por cliente.
  const createAgentGroupMutation = useMutation({
    mutationFn: async (values: AgentGroupFormValues) => {
      const { data } = await api.post(
        `/organizations/${detailOrgId}/agent-groups`,
        {
          ...values,
          memberIds: newGroupMemberIds,
        },
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      resetAgentGroupForm();
      setNewGroupMemberIds([]);
    },
    onError: showOperationError,
  });

  const removeAgentGroupMutation = useMutation({
    mutationFn: async (agentGroupId: string) => {
      await api.delete(
        `/organizations/${detailOrgId}/agent-groups/${agentGroupId}`,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  return {
    linkDeskMutation,
    unlinkDeskMutation,
    createAgentGroupMutation,
    removeAgentGroupMutation,
  };
}
