import { useState } from 'react';
import { createCnpjModalSubmit } from './createCnpjModalSubmit';

type UseOrganizationCnpjModalOptions = Omit<
  Parameters<typeof createCnpjModalSubmit>[0],
  | 'cnpjModalInput'
  | 'setCnpjModalError'
  | 'setIsLookingUpCnpjModal'
  | 'setIsCnpjModalOpen'
>;

export function useOrganizationCnpjModal({
  setDetailOrgId,
  setIsCnpjDataLocked,
  setMode,
  reset,
  setValue,
  resetAddressForm,
  pendingAddressRef,
}: UseOrganizationCnpjModalOptions) {
  // Modal para cadastro automático via CNPJ (Sankhya / Receita Federal)
  const [isCnpjModalOpen, setIsCnpjModalOpen] = useState(false);
  const [cnpjModalInput, setCnpjModalInput] = useState('');
  const [cnpjModalError, setCnpjModalError] = useState<string | null>(null);
  const [isLookingUpCnpjModal, setIsLookingUpCnpjModal] = useState(false);

  const handleCnpjModalSubmit = createCnpjModalSubmit({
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
  });

  return {
    isCnpjModalOpen,
    setIsCnpjModalOpen,
    cnpjModalInput,
    setCnpjModalInput,
    cnpjModalError,
    setCnpjModalError,
    isLookingUpCnpjModal,
    handleCnpjModalSubmit,
  };
}
