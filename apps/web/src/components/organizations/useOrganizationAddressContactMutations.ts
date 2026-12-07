import { useMutation } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import type { UseFormReset } from 'react-hook-form';
import { api } from '../../lib/api';
import type {
  AddressFormValues,
  ContactFormValues,
} from './organizationFormSchemas';

interface UseOrganizationAddressContactMutationsOptions {
  queryClient: QueryClient;
  detailOrgId: string | null;
  resetAddressForm: UseFormReset<AddressFormValues>;
  resetContactForm: UseFormReset<ContactFormValues>;
  showOperationError: (err: unknown) => void;
}

export function useOrganizationAddressContactMutations({
  queryClient,
  detailOrgId,
  resetAddressForm,
  resetContactForm,
  showOperationError,
}: UseOrganizationAddressContactMutationsOptions) {
  const addAddressMutation = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      const { data } = await api.post(
        `/organizations/${detailOrgId}/addresses`,
        values,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      resetAddressForm();
    },
    onError: showOperationError,
  });

  const removeAddressMutation = useMutation({
    mutationFn: async (addressId: string) => {
      await api.delete(`/organizations/${detailOrgId}/addresses/${addressId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  const addContactMutation = useMutation({
    mutationFn: async (values: ContactFormValues) => {
      const { data } = await api.post(
        `/organizations/${detailOrgId}/contacts`,
        values,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      resetContactForm();
    },
    onError: showOperationError,
  });

  const removeContactMutation = useMutation({
    mutationFn: async (contactId: string) => {
      await api.delete(`/organizations/${detailOrgId}/contacts/${contactId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  return {
    addAddressMutation,
    removeAddressMutation,
    addContactMutation,
    removeContactMutation,
  };
}
