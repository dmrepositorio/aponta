import type { Dispatch, SetStateAction } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import type { UseFormReset, UseFormSetValue } from 'react-hook-form';
import { EzEntityToolbar } from '../ds';
import type { buildOrganizationToolbarActions } from './buildOrganizationToolbarActions';
import type { OrgFormValues } from './organizationFormSchemas';
import type {
  Organization,
  OrganizationDetail,
} from './organizationsPageTypes';

interface OrganizationsEntityToolbarProps {
  mode: 'list' | 'form';
  setMode: (mode: 'list' | 'form') => void;
  detailOrgId: string | null;
  setDetailOrgId: (orgId: string | null) => void;
  orgDetail: OrganizationDetail | undefined;
  filteredOrgs: Organization[];
  focusedIndex: number;
  setFocusedIndex: (index: number) => void;
  selectedOrgs: Organization[];
  setDeleteTargets: (targets: Organization[]) => void;
  openDetail: (orgId: string) => void;
  backToList: () => void;
  isFilterPanelOpen: boolean;
  setIsFilterPanelOpen: Dispatch<SetStateAction<boolean>>;
  setScreenConfigInitialTab: (tab: 'grid' | 'form') => void;
  setIsScreenConfigModalOpen: (isOpen: boolean) => void;
  reset: UseFormReset<OrgFormValues>;
  setValue: UseFormSetValue<OrgFormValues>;
  setIsCnpjDataLocked: (locked: boolean) => void;
  queryClient: QueryClient;
  toolbarActions: ReturnType<typeof buildOrganizationToolbarActions>;
}

export function OrganizationsEntityToolbar({
  mode,
  setMode,
  detailOrgId,
  setDetailOrgId,
  orgDetail,
  filteredOrgs,
  focusedIndex,
  setFocusedIndex,
  selectedOrgs,
  setDeleteTargets,
  openDetail,
  backToList,
  isFilterPanelOpen,
  setIsFilterPanelOpen,
  setScreenConfigInitialTab,
  setIsScreenConfigModalOpen,
  reset,
  setValue,
  setIsCnpjDataLocked,
  queryClient,
  toolbarActions,
}: OrganizationsEntityToolbarProps) {
  // Navegar muda o foco. Somente a grade determina os alvos em lote.
  const navigateTo = (index: number) => {
    const target = filteredOrgs[index];
    if (!target) return;
    setFocusedIndex(index);
    if (mode === 'form' && detailOrgId) openDetail(target.id);
  };

  const currentOrg = detailOrgId
    ? orgDetail?.id === detailOrgId
      ? orgDetail
      : filteredOrgs.find((org) => org.id === detailOrgId)
    : undefined;
  const targets =
    mode === 'list' ? selectedOrgs : currentOrg ? [currentOrg] : [];

  // DMTE-560: a lixeira exclui de verdade, depois de consultar os vínculos no pop-up do DS.
  const handleDelete = () => {
    if (targets.length > 0) setDeleteTargets(targets);
  };

  const handleClone = () => {
    const active = targets[0] ?? filteredOrgs[focusedIndex];
    if (!active) return;
    setValue('name', `${active.name} (Cópia)`);
    setValue('legalName', active.legalName ?? '');
    setValue('documentType', active.documentType ?? 'CNPJ');
    setValue('workFolder', active.workFolder ?? '');
    setDetailOrgId(null);
    setIsCnpjDataLocked(false);
    setMode('form');
  };

  return (
    <EzEntityToolbar
      viewMode={mode === 'list' ? 'GRID' : 'FORM'}
      onToggleViewMode={(nextMode) => {
        if (nextMode === 'FORM') {
          const active =
            selectedOrgs[0] ?? filteredOrgs[focusedIndex] ?? filteredOrgs[0];
          if (active) {
            openDetail(active.id);
          } else {
            reset();
            setDetailOrgId(null);
            setMode('form');
          }
        } else {
          backToList();
        }
      }}
      isFilterOpen={isFilterPanelOpen}
      onToggleFilter={() => setIsFilterPanelOpen((prev) => !prev)}
      hasPrevious={focusedIndex > 0}
      onPrevious={() => navigateTo(focusedIndex - 1)}
      hasNext={focusedIndex < filteredOrgs.length - 1}
      onNext={() => navigateTo(focusedIndex + 1)}
      selectedCount={targets.length}
      onDelete={handleDelete}
      onClone={handleClone}
      onRefresh={() => {
        void queryClient.invalidateQueries({
          queryKey: ['organizations'],
        });
        if (detailOrgId) {
          void queryClient.invalidateQueries({
            queryKey: ['organizations', detailOrgId],
          });
        }
      }}
      onOpenGridConfig={() => {
        setScreenConfigInitialTab('grid');
        setIsScreenConfigModalOpen(true);
      }}
      onOpenFormConfig={() => {
        setScreenConfigInitialTab('form');
        setIsScreenConfigModalOpen(true);
      }}
      onOpenScreenConfig={() => {
        setScreenConfigInitialTab(mode === 'form' ? 'form' : 'grid');
        setIsScreenConfigModalOpen(true);
      }}
      recordCountText={
        mode === 'form' && detailOrgId
          ? `${focusedIndex >= 0 ? focusedIndex + 1 : 1} de ${filteredOrgs.length}`
          : undefined
      }
      actions={toolbarActions}
    />
  );
}
