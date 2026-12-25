import { clientAcronym } from './organizationFormSchemas';
import { useState } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import type {
  GeneralDraft,
  OrganizationBillingDraft,
  OrganizationDetail,
  OrganizationProfileDraft,
} from './organizationsPageTypes';
import { useOrganizationDetailSaveMutations } from './useOrganizationDetailSaveMutations';

interface UseOrganizationDetailDraftsOptions {
  queryClient: QueryClient;
  detailOrgId: string | null;
  orgDetail: OrganizationDetail | undefined;
  setInlineError: (message: string | null) => void;
}

/** Rascunhos do detalhe do cliente e as mutações que os salvam. */
export function useOrganizationDetailDrafts({
  queryClient,
  detailOrgId,
  orgDetail,
  setInlineError,
}: UseOrganizationDetailDraftsOptions) {
  // ORG-04 (#463): Razão Social e Nome Fantasia editam um rascunho local; só o botão Salvar envia o PATCH.
  const [generalDraft, setGeneralDraft] = useState<GeneralDraft | null>(null);
  const [generalErrors, setGeneralErrors] = useState<
    Partial<Record<keyof GeneralDraft, string>>
  >({});
  const [generalSaveError, setGeneralSaveError] = useState<string | null>(null);
  const [profileDraft, setProfileDraft] =
    useState<OrganizationProfileDraft | null>(null);
  const [billingDraft, setBillingDraft] =
    useState<OrganizationBillingDraft | null>(null);

  const {
    updateOrgMutation,
    showOperationError,
    saveGeneralMutation,
    attachUserMutation,
  } = useOrganizationDetailSaveMutations({
    queryClient,
    detailOrgId,
    setInlineError,
    setGeneralSaveError,
    setGeneralDraft,
  });

  const resetDetailDrafts = () => {
    setProfileDraft(null);
    setGeneralDraft(null);
    setGeneralErrors({});
    setGeneralSaveError(null);
    saveGeneralMutation.reset();
    setBillingDraft(null);
  };

  if (orgDetail && profileDraft === null) {
    setProfileDraft({
      serviceType: orgDetail.serviceType ?? '',
      healthStatus: orgDetail.healthStatus ?? '',
    });
  }

  if (orgDetail && generalDraft === null) {
    setGeneralDraft({
      acronym: orgDetail.acronym ?? '',
      legalName: orgDetail.legalName ?? '',
      name: orgDetail.name ?? '',
    });
  }
  const generalDirty =
    !!orgDetail &&
    !!generalDraft &&
    (generalDraft.acronym !== (orgDetail.acronym ?? '') ||
      generalDraft.legalName !== (orgDetail.legalName ?? '') ||
      generalDraft.name !== (orgDetail.name ?? ''));

  const saveGeneral = () => {
    if (!orgDetail || !generalDraft) return;
    const changes: Partial<GeneralDraft> = {};
    const errors: Partial<Record<keyof GeneralDraft, string>> = {};
    const fields: [keyof GeneralDraft, string, string][] = [
      ['legalName', orgDetail.legalName ?? '', 'Informe a Razão Social.'],
      ['name', orgDetail.name ?? '', 'Informe o Nome Fantasia.'],
    ];
    for (const [field, saved, emptyMessage] of fields) {
      if (generalDraft[field] === saved) continue;
      const value = generalDraft[field].trim();
      if (!value) errors[field] = emptyMessage;
      else if (value !== saved) changes[field] = value;
    }
    const normalized = clientAcronym.safeParse(generalDraft.acronym);
    if (!normalized.success)
      errors.acronym = normalized.error.issues[0].message;
    else if (normalized.data !== (orgDetail.acronym ?? ''))
      changes.acronym = normalized.data;
    setGeneralErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (Object.keys(changes).length === 0) {
      setGeneralDraft({
        acronym: orgDetail.acronym ?? '',
        legalName: orgDetail.legalName ?? '',
        name: orgDetail.name ?? '',
      });
      return;
    }
    saveGeneralMutation.mutate(changes);
  };

  return {
    generalDraft,
    setGeneralDraft,
    generalErrors,
    setGeneralErrors,
    generalSaveError,
    setGeneralSaveError,
    generalDirty,
    saveGeneral,
    saveGeneralMutation,
    profileDraft,
    setProfileDraft,
    billingDraft,
    setBillingDraft,
    resetDetailDrafts,
    updateOrgMutation,
    showOperationError,
    attachUserMutation,
  };
}
