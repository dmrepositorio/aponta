import { useMutation } from '@tanstack/react-query';
import type { UseFormSetValue } from 'react-hook-form';
import { api } from '../../lib/api';
import type { OrgFormValues } from './organizationFormSchemas';
import type { CnpjLookupResult } from './organizationsPageTypes';

interface UseOrganizationCnpjLookupMutationOptions {
  setValue: UseFormSetValue<OrgFormValues>;
  setCnpjLookupError: (message: string | null) => void;
  setIsCnpjDataLocked: (locked: boolean) => void;
}

export function useOrganizationCnpjLookupMutation({
  setValue,
  setCnpjLookupError,
  setIsCnpjDataLocked,
}: UseOrganizationCnpjLookupMutationOptions) {
  const cnpjLookupMutation = useMutation({
    mutationFn: async (cnpj: string) => {
      const { data } = await api.get<CnpjLookupResult>(
        '/organizations/cnpj-lookup',
        { params: { cnpj } },
      );
      return data;
    },
    onSuccess: (data) => {
      setCnpjLookupError(null);
      setValue('documentType', 'CNPJ');
      setValue('cnpj', data.cnpj);
      setValue('legalName', data.legalName);
      if (data.tradeName) setValue('name', data.tradeName);
      setIsCnpjDataLocked(true);
    },
    onError: () => {
      setCnpjLookupError(
        'CNPJ não encontrado ou inválido. Verifique e tente novamente.',
      );
    },
  });

  return { cnpjLookupMutation };
}
