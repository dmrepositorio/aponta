import type { RefObject } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import type { UseFormReset } from 'react-hook-form';
import { api } from '../../lib/api';
import type {
  OrgFormValues,
  AddressFormValues,
} from './organizationFormSchemas';
import {
  apiErrorMessage,
  duplicateDocumentMessage,
} from './organizationsPageErrors';
import type { Organization } from './organizationsPageTypes';

interface UseOrganizationCreateMutationOptions {
  queryClient: QueryClient;
  pendingAddressRef: RefObject<AddressFormValues | null>;
  reset: UseFormReset<OrgFormValues>;
  setMode: (mode: 'list' | 'form') => void;
  openDetail: (orgId: string) => void;
  setCreateError: (message: string | null) => void;
  setDuplicateDocument: (message: string | null) => void;
}

export function useOrganizationCreateMutation({
  queryClient,
  pendingAddressRef,
  reset,
  setMode,
  openDetail,
  setCreateError,
  setDuplicateDocument,
}: UseOrganizationCreateMutationOptions) {
  const createMutation = useMutation({
    mutationFn: async (values: OrgFormValues) => {
      const payload = {
        ...values,
        acronym: values.acronym || undefined,
        // DMTE-554: documento em branco não vai à API; '' colide na coluna única com outro cliente sem documento.
        cnpj: values.cnpj || undefined,
        cpf: values.cpf || undefined,
        billingDueDay: values.billingDueDay
          ? parseInt(values.billingDueDay, 10)
          : undefined,
      };
      const { data } = await api.post<Organization>('/organizations', payload);
      const pendingAddress = pendingAddressRef.current;
      pendingAddressRef.current = null;
      if (pendingAddress && (pendingAddress.zipCode || pendingAddress.street)) {
        try {
          await api.post(`/organizations/${data.id}/addresses`, pendingAddress);
        } catch {
          // endereço é complementar: não bloqueia o cadastro
        }
      }
      return data;
    },
    onMutate: () => setCreateError(null),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      reset();
      setMode('list');
      openDetail(data.id);
    },
    onError: (err) => {
      const duplicate = duplicateDocumentMessage(err);
      if (duplicate) setDuplicateDocument(duplicate);
      else
        setCreateError(
          apiErrorMessage(
            err,
            'Não foi possível cadastrar o cliente. Tente novamente.',
          ),
        );
    },
  });

  return { createMutation };
}
