import type { Dispatch, SetStateAction } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { InlineCellState } from './OrgInlineEdit';
import { duplicateDocumentMessage } from './organizationsPageErrors';
import type { Organization } from './organizationsPageTypes';

interface UseOrganizationInlinePatchMutationOptions {
  queryClient: QueryClient;
  detailOrgId: string | null;
  setInlineCells: Dispatch<SetStateAction<InlineCellState>>;
  setInlineError: (message: string | null) => void;
  setDuplicateDocument: (message: string | null) => void;
}

export function useOrganizationInlinePatchMutation({
  queryClient,
  detailOrgId,
  setInlineCells,
  setInlineError,
  setDuplicateDocument,
}: UseOrganizationInlinePatchMutationOptions) {
  const markInlineCells = (
    id: string,
    data: Partial<Organization>,
    state: 'saving' | 'error' | null,
  ) =>
    setInlineCells((prev) => {
      const next = { ...prev };
      for (const field of Object.keys(data)) {
        if (state) next[`${id}:${field}`] = state;
        else delete next[`${id}:${field}`];
      }
      return next;
    });

  const inlinePatchMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Organization>;
    }) => {
      const res = await api.patch<Organization>(`/organizations/${id}`, data);
      return res.data;
    },
    onMutate: ({ id, data }) => {
      setInlineError(null);
      markInlineCells(id, data, 'saving');
    },
    onSuccess: (_data, { id, data }) => {
      markInlineCells(id, data, null);
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      if (detailOrgId) {
        void queryClient.invalidateQueries({
          queryKey: ['organizations', detailOrgId],
        });
      }
    },
    onError: (err, { id, data }) => {
      markInlineCells(id, data, 'error');
      const duplicate = duplicateDocumentMessage(err);
      if (duplicate) {
        setDuplicateDocument(duplicate);
        return;
      }
      const message = (err as { response?: { data?: { message?: string } } })
        .response?.data?.message;
      setInlineError(message ?? 'Não foi possível salvar a alteração.');
    },
  });

  return { inlinePatchMutation };
}
