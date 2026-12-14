import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import { useState, useMemo, useEffect } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  EzAlert,
  EzEntityScreenConfigModal,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
} from '../components/ds';
import { EzEmptyCard as EzErrorCard } from '../components/ds/EzEmptyCard';
import {
  OrganizationDeleteDialog,
  type OrganizationDeleteResult,
} from '../components/organizations/OrganizationDeleteDialog';
import type { InlineCellState } from '../components/organizations/OrgInlineEdit';
import type {
  Organization,
  PendingConfirm,
} from '../components/organizations/organizationsPageTypes';
import { useOrganizationQueries } from '../components/organizations/useOrganizationQueries';
import { useOrganizationForms } from '../components/organizations/useOrganizationForms';
import { useOrganizationCreateMutation } from '../components/organizations/useOrganizationCreateMutation';
import { useOrganizationCnpjLookupMutation } from '../components/organizations/useOrganizationCnpjLookupMutation';
import { useOrganizationInlinePatchMutation } from '../components/organizations/useOrganizationInlinePatchMutation';
import {
  buildOrganizationExtraColumns,
  buildOrganizationMainColumns,
} from '../components/organizations/organizationColumns';
import { OrganizationsFilterDrawer } from '../components/organizations/OrganizationsFilterDrawer';
import { OrganizationsGridArea } from '../components/organizations/OrganizationsGridArea';
import { OrganizationCreateForm } from '../components/organizations/OrganizationCreateForm';
import { useOrganizationsScreenConfig } from '../components/organizations/useOrganizationsScreenConfig';
import { useOrganizationListFilters } from '../components/organizations/useOrganizationListFilters';
import { useHasPermission } from '../hooks/usePermissions';
import { useOrganizationDetailPanel } from '../components/organizations/useOrganizationDetailPanel';
import { useOrganizationCnpjModal } from '../components/organizations/useOrganizationCnpjModal';
import { buildOrganizationToolbarActions } from '../components/organizations/buildOrganizationToolbarActions';
import { OrganizationsEntityToolbar } from '../components/organizations/OrganizationsEntityToolbar';
import { OrganizationDetailPanel } from '../components/organizations/OrganizationDetailPanel';
import { OrganizationDuplicateDocumentModal } from '../components/organizations/OrganizationDuplicateDocumentModal';
import { OrganizationCnpjModal } from '../components/organizations/OrganizationCnpjModal';
import { OrganizationConfirmDialog } from '../components/organizations/OrganizationConfirmDialog';

export function OrganizationsPage() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  // #556 Lote 4c: com a flag ligada, usa permissão; sem flag usa role (retrocompatível).
  const isAdmin = useHasPermission('MANAGE_CLIENTS_AND_RESOURCE_GROUPS');

  // Tiflux-parity (#57): padrão Sankhya de alternância Modo Lista / Modo
  // Formulário (EzEntityToolbar), substituindo o antigo modal único.
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [detailOrgId, setDetailOrgId] = useState<string | null>(null);
  const [cnpjLookupError, setCnpjLookupError] = useState<string | null>(null);
  // ORG-01/ORG-03 (#463): confirmação compartilhada (inativar cliente e remover endereço, contato ou grupo).
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null,
  );

  const {
    screenConfig,
    setColumnVisibility,
    setColumnOrder,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
    isScreenConfigModalOpen,
    setIsScreenConfigModalOpen,
    screenConfigInitialTab,
    setScreenConfigInitialTab,
  } = useOrganizationsScreenConfig();

  const [selectedOrgs, setSelectedOrgs] = useState<Organization[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<Organization[] | null>(
    null,
  );
  // A grade guarda a seleção por posição da linha; sem falha, remontá-la limpa a seleção das linhas que saíram da lista.
  const [gridKey, setGridKey] = useState(0);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineCells, setInlineCells] = useState<InlineCellState>({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [duplicateDocument, setDuplicateDocument] = useState<string | null>(
    null,
  );
  const [focusedIndex, setFocusedIndex] = useState(0);

  // CNPJ e Razão Social são dados oficiais da Receita Federal: padrão Sankhya trava
  // esses campos após a busca, exigindo "Editar manualmente" para sobrescrevê-los.
  const [isCnpjDataLocked, setIsCnpjDataLocked] = useState(false);

  const {
    orgs,
    isLoadingOrgs,
    isErrorOrgs,
    refetchOrgs,
    usersList,
    isLoadingUsers,
    serviceDesks,
    orgDetail,
    isLoadingDetail,
  } = useOrganizationQueries({ isAdmin, mode, detailOrgId });

  const listFilters = useOrganizationListFilters(orgs);
  const { filteredOrgs, filtersHideAllOrgs, clearFilters } = listFilters;

  const organizationForms = useOrganizationForms();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    errors,
    documentType,
    resetAddressForm,
    pendingAddressRef,
  } = organizationForms;

  const { createMutation } = useOrganizationCreateMutation({
    queryClient,
    pendingAddressRef,
    reset,
    setMode,
    // O openDetail é declarado mais abaixo (usa a lista filtrada); a função adia a leitura até o cadastro terminar.
    openDetail: (orgId) => openDetail(orgId),
    setCreateError,
    setDuplicateDocument,
  });

  const detailPanel = useOrganizationDetailPanel({
    queryClient,
    detailOrgId,
    orgDetail,
    usersList,
    serviceDesks,
    organizationForms,
    setInlineError,
  });

  const { cnpjLookupMutation } = useOrganizationCnpjLookupMutation({
    setValue,
    setCnpjLookupError,
    setIsCnpjDataLocked,
  });

  const { inlinePatchMutation } = useOrganizationInlinePatchMutation({
    queryClient,
    detailOrgId,
    setInlineCells,
    setInlineError,
    setDuplicateDocument,
  });

  const cnpjModal = useOrganizationCnpjModal({
    setDetailOrgId,
    setIsCnpjDataLocked,
    setMode,
    reset,
    setValue,
    resetAddressForm,
    pendingAddressRef,
  });

  const openDetail = (orgId: string) => {
    const idx = filteredOrgs.findIndex((o) => o.id === orgId);
    if (idx !== -1) {
      setFocusedIndex(idx);
      setSelectedOrgs([filteredOrgs[idx]]);
    }
    detailPanel.setDetailTab('general');
    setDetailOrgId(orgId);
    detailPanel.resetDetailDrafts();
    setMode('form');
  };

  const backToList = () => {
    setMode('list');
    setDetailOrgId(null);
  };

  const orgColumns = useMemo<ColumnDef<Organization>[]>(
    () => [
      ...buildOrganizationMainColumns({ openDetail, inlinePatchMutation }),
      ...buildOrganizationExtraColumns({ inlinePatchMutation }),
    ],
    [],
  );

  const screenConfigColumns = useMemo(() => {
    return orgColumns.map((c) => {
      const colId = (c as any).accessorKey ?? c.id ?? '';
      const label = typeof c.header === 'string' ? c.header : colId;
      const isVisible = screenConfig.grid.columnVisibility[colId] !== false;
      return { id: colId, label, isVisible };
    });
  }, [orgColumns, screenConfig.grid.columnVisibility]);

  useEffect(() => {
    if (filtersHideAllOrgs) setSelectedOrgs([]);
  }, [filtersHideAllOrgs]);

  const handleDeleted = ({ deleted, failed }: OrganizationDeleteResult) => {
    setSelectedOrgs((current) =>
      current.filter((org) => failed.includes(org.id)),
    );
    if (failed.length === 0) setGridKey((key) => key + 1);
    if (detailOrgId && deleted.includes(detailOrgId)) {
      setDetailOrgId(null);
      setMode('list');
    }
    void queryClient.invalidateQueries({ queryKey: ['organizations'] });
  };

  const toolbarActions = buildOrganizationToolbarActions({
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
  });

  if (!isAdmin) {
    return (
      <div className="space-y-2">
        <h1 className="text-[18px] font-semibold text-gray-900">Clientes</h1>
        <p className="text-sm text-gray-500">
          Somente administradores podem gerenciar empresas.
        </p>
      </div>
    );
  }

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title="Clientes"
          showBackButton={mode === 'form'}
          onBack={backToList}
        />
      }
    >
      <div className="space-y-6">
        {isLoadingOrgs ? (
          <EzSpinner label="Carregando…" />
        ) : isErrorOrgs && !orgs ? (
          // ORG-06 (#470): falha de rede não pode parecer lista vazia nem spinner infinito.
          <EzErrorCard
            variant="error"
            title="Não foi possível carregar os clientes."
            description="Verifique a conexão e tente novamente."
            onRetry={() => void refetchOrgs()}
          />
        ) : (
          <div className="bg-white rounded-[10px] border border-gray-200 overflow-hidden shadow-xs flex flex-col">
            {/* Sankhya Standard Entity Toolbar */}
            <OrganizationsEntityToolbar
              mode={mode}
              setMode={setMode}
              detailOrgId={detailOrgId}
              setDetailOrgId={setDetailOrgId}
              orgDetail={orgDetail}
              filteredOrgs={filteredOrgs}
              focusedIndex={focusedIndex}
              setFocusedIndex={setFocusedIndex}
              selectedOrgs={selectedOrgs}
              setSelectedOrgs={setSelectedOrgs}
              setDeleteTargets={setDeleteTargets}
              openDetail={openDetail}
              backToList={backToList}
              isFilterPanelOpen={listFilters.isFilterPanelOpen}
              setIsFilterPanelOpen={listFilters.setIsFilterPanelOpen}
              setScreenConfigInitialTab={setScreenConfigInitialTab}
              setIsScreenConfigModalOpen={setIsScreenConfigModalOpen}
              reset={reset}
              setValue={setValue}
              setIsCnpjDataLocked={setIsCnpjDataLocked}
              queryClient={queryClient}
              toolbarActions={toolbarActions}
            />

            {inlineError && (
              <EzAlert variant="error" onClose={() => setInlineError(null)}>
                {inlineError}
              </EzAlert>
            )}

            {mode === 'list' && (
              <div className="relative flex flex-1 overflow-hidden min-h-[420px]">
                {/* Lateral Filter Drawer com Filtros Dinâmicos e Filtros Salvos */}
                <OrganizationsFilterDrawer
                  {...listFilters}
                  screenConfig={screenConfig}
                  saveFilter={saveFilter}
                  deleteFilter={deleteFilter}
                />

                {/* Grid Content */}
                <OrganizationsGridArea
                  orgs={orgs}
                  filteredOrgs={filteredOrgs}
                  filtersHideAllOrgs={filtersHideAllOrgs}
                  clearFilters={clearFilters}
                  inlineCells={inlineCells}
                  gridKey={gridKey}
                  orgColumns={orgColumns}
                  screenConfig={screenConfig}
                  setColumnOrder={setColumnOrder}
                  setSelectedOrgs={setSelectedOrgs}
                  setFocusedIndex={setFocusedIndex}
                />
              </div>
            )}

            {mode === 'form' && !detailOrgId && (
              <OrganizationCreateForm
                handleSubmit={handleSubmit}
                createMutation={createMutation}
                createError={createError}
                setCreateError={setCreateError}
                backToList={backToList}
                register={register}
                getValues={getValues}
                errors={errors}
                documentType={documentType}
                isCnpjDataLocked={isCnpjDataLocked}
                setIsCnpjDataLocked={setIsCnpjDataLocked}
                cnpjLookupMutation={cnpjLookupMutation}
                cnpjLookupError={cnpjLookupError}
                setCnpjLookupError={setCnpjLookupError}
              />
            )}

            {mode === 'form' &&
              detailOrgId &&
              (isLoadingDetail || !orgDetail ? (
                <div className="p-8">
                  <EzSpinner label="Carregando…" />
                </div>
              ) : (
                <OrganizationDetailPanel
                  orgDetail={orgDetail}
                  detailPanel={detailPanel}
                  organizationForms={organizationForms}
                  setPendingConfirm={setPendingConfirm}
                  detailOrgId={detailOrgId}
                  orgs={orgs}
                  isLoadingUsers={isLoadingUsers}
                />
              ))}
          </div>
        )}
      </div>

      {isScreenConfigModalOpen && (
        <EzEntityScreenConfigModal
          columns={screenConfigColumns}
          onToggleColumn={(colId) =>
            setColumnVisibility((prev) => ({
              ...prev,
              [colId]: !prev[colId],
            }))
          }
          density={screenConfig.grid.density}
          onDensityChange={setDensity}
          formLayout={screenConfig.form.layout}
          onFormLayoutChange={setFormLayout}
          onRestoreDefaults={restoreDefaults}
          onClose={() => setIsScreenConfigModalOpen(false)}
          initialTab={screenConfigInitialTab}
        />
      )}

      <OrganizationDuplicateDocumentModal
        duplicateDocument={duplicateDocument}
        setDuplicateDocument={setDuplicateDocument}
      />

      <OrganizationCnpjModal {...cnpjModal} />
      {deleteTargets && (
        <OrganizationDeleteDialog
          targets={deleteTargets}
          onClose={() => setDeleteTargets(null)}
          onDone={handleDeleted}
        />
      )}
      <OrganizationConfirmDialog
        pendingConfirm={pendingConfirm}
        setPendingConfirm={setPendingConfirm}
      />
    </EzPageLayout>
  );
}

export default OrganizationsPage;
