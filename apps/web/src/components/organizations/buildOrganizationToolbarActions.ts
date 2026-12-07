import { FilePlus, Plus, RefreshCw, Search } from 'lucide-react';
import type { UseFormReset } from 'react-hook-form';
import { api } from '../../lib/api';
import type { OrgFormValues } from './organizationFormSchemas';
import type {
  CnpjLookupResult,
  Organization,
  OrganizationMutation,
} from './organizationsPageTypes';
import type { useOrganizationCnpjModal } from './useOrganizationCnpjModal';
import type { useOrganizationInlinePatchMutation } from './useOrganizationInlinePatchMutation';

interface OrganizationToolbarActionsOptions {
  reset: UseFormReset<OrgFormValues>;
  setCreateError: (message: string | null) => void;
  setDetailOrgId: (orgId: string | null) => void;
  setIsCnpjDataLocked: (locked: boolean) => void;
  setMode: (mode: 'list' | 'form') => void;
  cnpjModal: Pick<
    ReturnType<typeof useOrganizationCnpjModal>,
    'setCnpjModalInput' | 'setCnpjModalError' | 'setIsCnpjModalOpen'
  >;
  selectedOrgs: Organization[];
  filteredOrgs: Organization[];
  focusedIndex: number;
  cnpjLookupMutation: OrganizationMutation<string>;
  inlinePatchMutation: Pick<
    ReturnType<
      typeof useOrganizationInlinePatchMutation
    >['inlinePatchMutation'],
    'mutate'
  >;
  setCnpjLookupError: (message: string | null) => void;
}

/** Itens do menu de ações da barra de ferramentas de clientes. */
export function buildOrganizationToolbarActions({
  reset,
  setCreateError,
  setDetailOrgId,
  setIsCnpjDataLocked,
  setMode,
  cnpjModal,
  selectedOrgs,
  filteredOrgs,
  focusedIndex,
  cnpjLookupMutation,
  inlinePatchMutation,
  setCnpjLookupError,
}: OrganizationToolbarActionsOptions) {
  const { setCnpjModalInput, setCnpjModalError, setIsCnpjModalOpen } =
    cnpjModal;

  return [
    {
      label: 'Cadastrar manualmente',
      icon: FilePlus,
      onClick: () => {
        reset();
        setCreateError(null);
        setDetailOrgId(null);
        setIsCnpjDataLocked(false);
        setMode('form');
      },
    },
    {
      label: 'Cadastrar por CNPJ',
      icon: Plus,
      onClick: () => {
        setCnpjModalInput('');
        setCnpjModalError(null);
        setIsCnpjModalOpen(true);
      },
    },
    {
      label: 'Consultar CNPJ na Receita',
      icon: Search,
      onClick: () => {
        const active = selectedOrgs[0] ?? filteredOrgs[focusedIndex];
        if (active?.cnpj) {
          cnpjLookupMutation.mutate(active.cnpj);
        }
      },
    },
    {
      label: 'Atualizar dados pela Receita',
      icon: RefreshCw,
      onClick: () => {
        const active = selectedOrgs[0] ?? filteredOrgs[focusedIndex];
        if (!active?.cnpj) return;
        api
          .get<CnpjLookupResult>('/organizations/cnpj-lookup', {
            params: { cnpj: active.cnpj },
          })
          .then(({ data }) =>
            inlinePatchMutation.mutate({
              id: active.id,
              data: {
                legalName: data.legalName,
                ...(data.tradeName ? { name: data.tradeName } : {}),
              },
            }),
          )
          .catch(() =>
            setCnpjLookupError(
              'CNPJ não encontrado ou inválido. Verifique e tente novamente.',
            ),
          );
      },
    },
  ];
}
