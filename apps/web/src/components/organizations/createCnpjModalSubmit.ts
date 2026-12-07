import type { RefObject } from 'react';
import type { UseFormReset, UseFormSetValue } from 'react-hook-form';
import { api } from '../../lib/api';
import type {
  OrgFormValues,
  AddressFormValues,
} from './organizationFormSchemas';
import type { CnpjLookupResult } from './organizationsPageTypes';

interface CreateCnpjModalSubmitOptions {
  cnpjModalInput: string;
  setCnpjModalError: (message: string | null) => void;
  setIsLookingUpCnpjModal: (isLookingUp: boolean) => void;
  setIsCnpjModalOpen: (isOpen: boolean) => void;
  setDetailOrgId: (orgId: string | null) => void;
  setIsCnpjDataLocked: (locked: boolean) => void;
  setMode: (mode: 'list' | 'form') => void;
  reset: UseFormReset<OrgFormValues>;
  setValue: UseFormSetValue<OrgFormValues>;
  resetAddressForm: UseFormReset<AddressFormValues>;
  pendingAddressRef: RefObject<AddressFormValues | null>;
}

export function createCnpjModalSubmit({
  cnpjModalInput,
  setCnpjModalError,
  setIsLookingUpCnpjModal,
  setIsCnpjModalOpen,
  setDetailOrgId,
  setIsCnpjDataLocked,
  setMode,
  reset,
  setValue,
  resetAddressForm,
  pendingAddressRef,
}: CreateCnpjModalSubmitOptions) {
  return async () => {
    const rawDigits = cnpjModalInput.replace(/\D/g, '');
    if (rawDigits.length !== 14) {
      setCnpjModalError('CNPJ deve conter 14 dígitos.');
      return;
    }
    setIsLookingUpCnpjModal(true);
    setCnpjModalError(null);
    try {
      const { data } = await api.get<CnpjLookupResult>(
        '/organizations/cnpj-lookup',
        {
          params: { cnpj: rawDigits },
        },
      );
      reset();
      setValue('documentType', 'CNPJ');
      setValue('cnpj', data.cnpj);
      setValue('legalName', data.legalName);
      setValue('name', data.tradeName || data.legalName);
      if (data.address) {
        pendingAddressRef.current = {
          zipCode: data.address.zipCode ?? '',
          street: data.address.street ?? '',
          neighborhood: data.address.neighborhood ?? '',
          city: data.address.city ?? '',
          state: data.address.state ?? '',
          complement: data.address.complement ?? '',
        };
        resetAddressForm({
          zipCode: data.address.zipCode ?? '',
          street: data.address.street ?? '',
          neighborhood: data.address.neighborhood ?? '',
          city: data.address.city ?? '',
          state: data.address.state ?? '',
          complement: data.address.complement ?? '',
        });
      }
      setIsCnpjModalOpen(false);
      setDetailOrgId(null);
      setIsCnpjDataLocked(true);
      setMode('form');
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      setCnpjModalError(
        status === 404 || status === 400
          ? 'CNPJ não encontrado ou inválido na Receita Federal.'
          : 'Não foi possível consultar a Receita Federal agora. Tente novamente em instantes.',
      );
    } finally {
      setIsLookingUpCnpjModal(false);
    }
  };
}
