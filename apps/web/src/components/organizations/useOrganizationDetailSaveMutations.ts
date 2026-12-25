import type { Dispatch, SetStateAction } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { apiErrorMessage } from './organizationsPageErrors';
import type {
  GeneralDraft,
  Organization,
  OrganizationDetail,
} from './organizationsPageTypes';

interface UseOrganizationDetailSaveMutationsOptions {
  queryClient: QueryClient;
  detailOrgId: string | null;
  setInlineError: (message: string | null) => void;
  setGeneralSaveError: (message: string | null) => void;
  setGeneralDraft: Dispatch<SetStateAction<GeneralDraft | null>>;
}

export function useOrganizationDetailSaveMutations({
  queryClient,
  detailOrgId,
  setInlineError,
  setGeneralSaveError,
  setGeneralDraft,
}: UseOrganizationDetailSaveMutationsOptions) {
  const updateOrgMutation = useMutation({
    mutationFn: async (values: Partial<Organization>) => {
      const { data } = await api.patch<Organization>(
        `/organizations/${detailOrgId}`,
        values,
      );
      return data;
    },
    onMutate: () => setInlineError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: (err) =>
      setInlineError(
        apiErrorMessage(err, 'Não foi possível salvar a alteração.'),
      ),
  });

  // ORG-02 (#463): mutações do detalhe do cliente mostram a mensagem da API no alerta da página.
  const showOperationError = (err: unknown) =>
    setInlineError(
      apiErrorMessage(
        err,
        'Não foi possível concluir a operação. Tente novamente.',
      ),
    );

  const saveGeneralMutation = useMutation({
    mutationFn: async (values: Partial<GeneralDraft>) => {
      const { data } = await api.patch<Organization>(
        `/organizations/${detailOrgId}`,
        values.acronym === '' ? { ...values, acronym: null } : values,
      );
      return data;
    },
    onMutate: () => setGeneralSaveError(null),
    onSuccess: (_data, values) => {
      // O rascunho segue o que foi salvo (sem espaços nas pontas) e o cache já reflete o cadastro antes da releitura.
      setGeneralDraft((prev) => (prev ? { ...prev, ...values } : prev));
      queryClient.setQueryData<OrganizationDetail>(
        ['organizations', detailOrgId],
        (old) => (old ? { ...old, ...values } : old),
      );
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: (err) =>
      setGeneralSaveError(
        apiErrorMessage(
          err,
          'Não foi possível salvar as alterações. Tente novamente.',
        ),
      ),
  });

  const attachUserMutation = useMutation({
    mutationFn: async ({
      userId,
      orgId,
    }: {
      userId: string;
      orgId: string | null;
    }) => {
      await api.patch(`/users/${userId}`, { organizationId: orgId });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  return {
    updateOrgMutation,
    showOperationError,
    saveGeneralMutation,
    attachUserMutation,
  };
}
