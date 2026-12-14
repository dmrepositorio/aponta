import { useMemo, useState } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import type {
  OrganizationDetail,
  OrganizationDetailTab,
  OrganizationUser,
  ServiceDeskRef,
} from './organizationsPageTypes';
import { useOrganizationAddressContactMutations } from './useOrganizationAddressContactMutations';
import { useOrganizationDeskGroupMutations } from './useOrganizationDeskGroupMutations';
import { useOrganizationDetailDrafts } from './useOrganizationDetailDrafts';
import type { useOrganizationForms } from './useOrganizationForms';

interface UseOrganizationDetailPanelOptions {
  queryClient: QueryClient;
  detailOrgId: string | null;
  orgDetail: OrganizationDetail | undefined;
  usersList: OrganizationUser[] | undefined;
  serviceDesks: ServiceDeskRef[] | undefined;
  organizationForms: ReturnType<typeof useOrganizationForms>;
  setInlineError: (message: string | null) => void;
}

/** Estado do detalhe do cliente. É chamado pela página, e não pelo painel, porque o painel desmonta ao voltar para a lista. */
export function useOrganizationDetailPanel({
  queryClient,
  detailOrgId,
  orgDetail,
  usersList,
  serviceDesks,
  organizationForms,
  setInlineError,
}: UseOrganizationDetailPanelOptions) {
  const { resetAddressForm, resetContactForm, resetAgentGroupForm } =
    organizationForms;
  const [detailTab, setDetailTab] = useState<OrganizationDetailTab>('general');
  const [linkDeskId, setLinkDeskId] = useState<string>('');
  const [newGroupMemberIds, setNewGroupMemberIds] = useState<
    (string | number)[]
  >([]);
  // ORG-08 (#470): busca client-side por nome ou e-mail na aba Usuários.
  const [userSearch, setUserSearch] = useState('');

  const detailDrafts = useOrganizationDetailDrafts({
    queryClient,
    detailOrgId,
    orgDetail,
    setInlineError,
  });
  const { showOperationError, generalDraft } = detailDrafts;

  const {
    addAddressMutation,
    removeAddressMutation,
    addContactMutation,
    removeContactMutation,
  } = useOrganizationAddressContactMutations({
    queryClient,
    detailOrgId,
    resetAddressForm,
    resetContactForm,
    showOperationError,
  });

  const {
    linkDeskMutation,
    unlinkDeskMutation,
    createAgentGroupMutation,
    removeAgentGroupMutation,
  } = useOrganizationDeskGroupMutations({
    queryClient,
    detailOrgId,
    setLinkDeskId,
    newGroupMemberIds,
    setNewGroupMemberIds,
    resetAgentGroupForm,
    showOperationError,
  });

  const linkedDeskIds = new Set(
    (orgDetail?.serviceDesks ?? []).map((d) => d.id),
  );
  const availableDesksToLink = (serviceDesks ?? []).filter(
    (d) => !linkedDeskIds.has(d.id),
  );

  const userOptions = (Array.isArray(usersList) ? usersList : []).map((u) => ({
    label: `${u.name} (${u.email})`,
    value: u.id,
  }));

  const clientUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return (Array.isArray(usersList) ? usersList : [])
      .filter((u) => u.role.includes('CLIENT'))
      .filter(
        (u) =>
          !query ||
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query),
      );
  }, [usersList, userSearch]);

  return {
    ...detailDrafts,
    // Calculados aqui, e não na aba: o render que cria o rascunho é descartado antes de a aba montar.
    legalNameValue: generalDraft?.legalName ?? '',
    nameValue: generalDraft?.name ?? '',
    detailTab,
    setDetailTab,
    linkDeskId,
    setLinkDeskId,
    newGroupMemberIds,
    setNewGroupMemberIds,
    userSearch,
    setUserSearch,
    addAddressMutation,
    removeAddressMutation,
    addContactMutation,
    removeContactMutation,
    linkDeskMutation,
    unlinkDeskMutation,
    createAgentGroupMutation,
    removeAgentGroupMutation,
    availableDesksToLink,
    userOptions,
    clientUsers,
  };
}
