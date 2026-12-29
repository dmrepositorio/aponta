import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useForm } from 'react-hook-form';
import { useMemo, useState } from 'react';
import { api } from '../lib/api';
import { MesaSaveProvider, useMesaPending } from '../components/mesaSave';
import {
  EzEmptyCard,
  EzEntityScreenConfigModal,
  EzEntityToolbar,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
} from '../components/ds';
import { applyDynamicFilters } from '../components/ds/EzDynamicFilter';
import type { EzDynamicFilterRule } from '../components/ds/EzDynamicFilter';
import { useUserScreenConfig } from '../hooks/useUserScreenConfig';
import { useHasPermission } from '../hooks/usePermissions';
import { apiErrorMessage } from '../hooks/useUsers';
import { ServiceDeskCreateForm } from '../components/service-desks/ServiceDeskCreateForm';
import { ServiceDeskDetail } from '../components/service-desks/ServiceDeskDetail';
import { ServiceDesksDeleteSummaryAlert } from '../components/service-desks/ServiceDesksDeleteSummaryAlert';
import { ServiceDesksFilterDrawer } from '../components/service-desks/ServiceDesksFilterDrawer';
import { ServiceDesksGridContent } from '../components/service-desks/ServiceDesksGridContent';
import { serviceDeskColumns } from '../components/service-desks/ServiceDesksPageColumns';
import { ServiceDesksPageDialogs } from '../components/service-desks/ServiceDesksPageDialogs';
import {
  SERVICE_DESK_FILTER_FIELDS,
  serviceDeskFormSchema,
  type DeleteSummary,
  type ServiceDesk,
  type ServiceDeskFormValues,
  type ServiceDeskStatusFilter,
} from '../components/service-desks/serviceDesksPageCommon';

/**
 * ADMIN-only page for managing departments (API resource: "service desk").
 *
 * Standardized on the Sankhya ERP grid pattern (parity with
 * OrganizationsPage / TicketsPage): EzEntityToolbar for Incluir / Recarregar
 * / Excluir / Duplicar / Configurar colunas, plus per-user column
 * configuration via useUserScreenConfig. Scope kept proportional to this
 * screen's size — no Endereços/Contatos/Relacionamentos tabs, since a
 * department has none of that; the existing ADMIN-only guard and the
 * ServiceDeskEditor / ServiceDeskSlaEditor / BusinessHoursEditor detail
 * editors are untouched.
 */
function ServiceDesksPageContent() {
  const queryClient = useQueryClient();
  // #556 Lote 4c: com a flag ligada, usa permissão; sem flag usa role (retrocompatível).
  const isAdmin = useHasPermission('MANAGE_SERVICE_DESKS');

  // Sankhya parity: Modo Grade (lista) / Modo Formulário (criação ou
  // detalhe), controlado pela EzEntityToolbar — mesmo padrão de
  // OrganizationsPage/TicketsPage.
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [selectedDeskId, setSelectedDeskId] = useState<string | null>(null);
  const [selectedDesks, setSelectedDesks] = useState<ServiceDesk[]>([]);
  const [isScreenConfigModalOpen, setIsScreenConfigModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('basics');
  // MSA-01/02: exclusão em lote passa por dialog; o resultado do lote fica num alerta.
  const [deleteTargets, setDeleteTargets] = useState<ServiceDesk[] | null>(
    null,
  );
  const [deleteRunning, setDeleteRunning] = useState(false);
  const [deleteSummary, setDeleteSummary] = useState<DeleteSummary | null>(
    null,
  );
  // MSA-05: faixa e total filtrado informados pela grade (mesma conta do rodapé dela).
  const [pageInfo, setPageInfo] = useState({ inicio: 0, fim: 0, total: 0 });
  // MSA-08: nome repetido (409) marca o campo Nome. MSA-09: aviso do que o Duplicar copia.
  const [nameConflict, setNameConflict] = useState(false);
  const [cloneSource, setCloneSource] = useState<string | null>(null);

  // DMTE-533: alteração não salva pede confirmação antes de trocar de aba, voltar ou abrir outra mesa.
  const hasPending = useMesaPending();
  const [discardAction, setDiscardAction] = useState<(() => void) | null>(null);
  const guard = (action: () => void) =>
    hasPending ? setDiscardAction(() => action) : action();

  // Sankhya parity: painel de filtros lateral (EzFilterDrawer) com filtros
  // dinâmicos e filtros salvos, mesmo padrão de OrganizationsPage.tsx.
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] =
    useState<ServiceDeskStatusFilter>('ALL');
  const [dynamicRules, setDynamicRules] = useState<EzDynamicFilterRule[]>([]);
  const [activeSavedFilterId, setActiveSavedFilterId] = useState<string | null>(
    null,
  );

  const {
    config: screenConfig,
    setColumnVisibility,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
  } = useUserScreenConfig('service-desks', {
    grid: {
      columnVisibility: {},
      density: 'compact',
    },
    form: {
      layout: 'CASCADE',
    },
    viewMode: 'GRID',
  });

  const {
    data: serviceDesks,
    isLoading,
    isError: isLoadError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['service-desks'],
    queryFn: async () => {
      const { data } = await api.get<ServiceDesk[]>('/service-desks');
      return data;
    },
    enabled: isAdmin,
  });

  const { data: agents } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const { data } =
        await api.get<{ id: string; name: string; email: string }[]>(
          '/users/agents',
        );
      return data;
    },
    enabled: isAdmin,
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ServiceDeskFormValues>({
    resolver: zodResolver(serviceDeskFormSchema),
    defaultValues: { name: '', displayName: '', description: '' },
  });

  const createMutation = useMutation({
    mutationFn: async (values: ServiceDeskFormValues) => {
      const payload = {
        name: values.name,
        ...(values.displayName ? { displayName: values.displayName } : {}),
        ...(values.description ? { description: values.description } : {}),
      };
      const { data } = await api.post<ServiceDesk>('/service-desks', payload);
      return data;
    },
    onMutate: () => setNameConflict(false),
    onSuccess: (created) => {
      // MSA-09: abre a mesa nova nas abas de configuração; o cache já a inclui para o detalhe achar a mesa.
      queryClient.setQueryData<ServiceDesk[]>(['service-desks'], (old) => [
        ...(old ?? []).filter((desk) => desk.id !== created.id),
        created,
      ]);
      void queryClient.invalidateQueries({ queryKey: ['service-desks'] });
      reset();
      setCloneSource(null);
      openDetail(created.id);
    },
    onError: (error) =>
      setNameConflict(
        axios.isAxiosError(error) && error.response?.status === 409,
      ),
  });

  const openDetail = (deskId: string) => {
    setSelectedDeskId(deskId);
    setActiveTab('basics');
    setMode('form');
  };

  const backToList = () => {
    setMode('list');
    setSelectedDeskId(null);
  };

  const handleInsert = () => {
    reset();
    createMutation.reset();
    setNameConflict(false);
    setCloneSource(null);
    setSelectedDeskId(null);
    setMode('form');
  };

  const handleClone = () => {
    const active = selectedDesks[0];
    if (!active) return;
    reset();
    createMutation.reset();
    setNameConflict(false);
    setCloneSource(active.name);
    setValue('name', `${active.name} (Cópia)`);
    setSelectedDeskId(null);
    setMode('form');
  };

  const handleDelete = () => {
    if (selectedDesks.length === 0) return;
    setDeleteSummary(null);
    setDeleteTargets(selectedDesks);
  };

  // MSA-01/02: só o Confirmar do dialog dispara as exclusões; allSettled junta o resultado do lote
  // e a seleção só muda depois dele (ficam selecionadas as mesas que falharam).
  const confirmDelete = async () => {
    if (!deleteTargets) return;
    setDeleteRunning(true);
    const results = await Promise.allSettled(
      deleteTargets.map((desk) => api.delete(`/service-desks/${desk.id}`)),
    );
    const failures = results.flatMap((result, index) =>
      result.status === 'rejected'
        ? [
            {
              id: deleteTargets[index].id,
              name: deleteTargets[index].name,
              message: apiErrorMessage(
                result.reason,
                'Não foi possível excluir a mesa.',
              ),
            },
          ]
        : [],
    );
    setDeleteSummary(
      failures.length > 0
        ? { deleted: deleteTargets.length - failures.length, failures }
        : null,
    );
    setSelectedDesks((current) =>
      current.filter((desk) =>
        failures.some((failure) => failure.id === desk.id),
      ),
    );
    void queryClient.invalidateQueries({ queryKey: ['service-desks'] });
    setDeleteRunning(false);
    setDeleteTargets(null);
  };

  const clearFilters = () => {
    setFilterSearch('');
    setFilterStatus('ALL');
    setDynamicRules([]);
    setActiveSavedFilterId(null);
  };

  // Sankhya parity: mesmo pipeline de filtragem de OrganizationsPage.tsx
  // (filteredOrgs) — status, busca por texto e, por fim, filtros dinâmicos.
  const filteredDesks = useMemo(() => {
    const base = (serviceDesks ?? []).filter((desk) => {
      if (filterStatus === 'ACTIVE' && desk.active === false) return false;
      if (filterStatus === 'INACTIVE' && desk.active !== false) return false;
      if (filterSearch.trim()) {
        const query = filterSearch.toLowerCase().trim();
        const matchesName = desk.name.toLowerCase().includes(query);
        const matchesDisplayName = desk.displayName
          ?.toLowerCase()
          .includes(query);
        if (!matchesName && !matchesDisplayName) return false;
      }
      return true;
    });
    return applyDynamicFilters(base, dynamicRules, SERVICE_DESK_FILTER_FIELDS);
  }, [serviceDesks, filterStatus, filterSearch, dynamicRules]);

  if (!isAdmin) {
    // MSA-06: o guard é só UX (a autorização é do backend); mantém o layout e o cabeçalho do DS.
    return (
      <EzPageLayout header={<EzPageHeader title="Mesa" />}>
        <EzEmptyCard
          title="Acesso restrito"
          description="Você não tem permissão para ver esta página. Somente administradores podem gerenciar mesas. Procure um administrador."
        />
      </EzPageLayout>
    );
  }

  const serviceDeskGridColumns = serviceDeskColumns(openDetail);
  const screenConfigColumns = serviceDeskGridColumns.map((c) => {
    const colId = (c as { accessorKey?: string }).accessorKey ?? c.id ?? '';
    const label = typeof c.header === 'string' ? c.header : colId;
    const isVisible = screenConfig.grid.columnVisibility[colId] !== false;
    return { id: colId, label, isVisible };
  });

  const totalCount = serviceDesks?.length ?? 0;
  const activeDesk =
    serviceDesks?.find((desk) => desk.id === selectedDeskId) ?? null;
  const recordCountText =
    mode === 'form' && selectedDeskId
      ? `1 de ${totalCount}`
      : filteredDesks.length === 0
        ? '0 - 0 de 0'
        : `${pageInfo.inicio} - ${pageInfo.fim} de ${pageInfo.total}`;

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title={
            mode === 'form' && activeDesk
              ? activeDesk.displayName || activeDesk.name
              : 'Mesa'
          }
          showBackButton={mode === 'form'}
          onBack={() => guard(backToList)}
        />
      }
    >
      <div className="space-y-4">
        {isLoading ? (
          <EzSpinner label="Carregando…" />
        ) : (
          <div className="bg-surface rounded-[10px] border border-gray-200 overflow-hidden shadow-xs flex flex-col">
            <EzEntityToolbar
              viewMode={mode === 'list' ? 'GRID' : 'FORM'}
              onToggleViewMode={(nextMode) =>
                guard(() => {
                  if (nextMode === 'FORM') {
                    const active = selectedDesks[0] ?? serviceDesks?.[0];
                    if (active) {
                      openDetail(active.id);
                    } else {
                      handleInsert();
                    }
                  } else {
                    backToList();
                  }
                })
              }
              onInsert={() => guard(handleInsert)}
              insertAriaLabel="Nova mesa"
              insertTooltip="Nova mesa"
              isFilterOpen={isFilterPanelOpen}
              onToggleFilter={() => setIsFilterPanelOpen((prev) => !prev)}
              selectedCount={selectedDesks.length}
              onDelete={handleDelete}
              onClone={() => guard(handleClone)}
              cloneTooltip="Duplicar (copia só o nome; as configurações não são copiadas)"
              onRefresh={() =>
                void queryClient.invalidateQueries({
                  queryKey: ['service-desks'],
                })
              }
              onOpenGridConfig={() => setIsScreenConfigModalOpen(true)}
              onOpenScreenConfig={() => setIsScreenConfigModalOpen(true)}
              recordCountText={recordCountText}
            />

            {deleteSummary && (
              <ServiceDesksDeleteSummaryAlert
                deleteSummary={deleteSummary}
                setDeleteSummary={setDeleteSummary}
              />
            )}

            {mode === 'form' && (
              <div className="p-4 md:p-6">
                {selectedDeskId === null ? (
                  <ServiceDeskCreateForm
                    handleSubmit={handleSubmit}
                    createMutation={createMutation}
                    cloneSource={cloneSource}
                    errors={errors}
                    nameConflict={nameConflict}
                    register={register}
                    setNameConflict={setNameConflict}
                  />
                ) : activeDesk ? (
                  <ServiceDeskDetail
                    activeDesk={activeDesk}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    guard={guard}
                    hasPending={hasPending}
                    agents={agents}
                  />
                ) : null}
              </div>
            )}

            {mode === 'list' && (
              <div className="relative flex flex-1 overflow-hidden min-h-[420px]">
                <ServiceDesksFilterDrawer
                  isFilterPanelOpen={isFilterPanelOpen}
                  setIsFilterPanelOpen={setIsFilterPanelOpen}
                  clearFilters={clearFilters}
                  screenConfig={screenConfig}
                  activeSavedFilterId={activeSavedFilterId}
                  setActiveSavedFilterId={setActiveSavedFilterId}
                  filterSearch={filterSearch}
                  setFilterSearch={setFilterSearch}
                  filterStatus={filterStatus}
                  setFilterStatus={setFilterStatus}
                  dynamicRules={dynamicRules}
                  setDynamicRules={setDynamicRules}
                  saveFilter={saveFilter}
                  deleteFilter={deleteFilter}
                />

                {/* Grid Content */}
                <ServiceDesksGridContent
                  isLoadError={isLoadError}
                  serviceDesks={serviceDesks}
                  isFetching={isFetching}
                  refetch={refetch}
                  filteredDesks={filteredDesks}
                  totalCount={totalCount}
                  guard={guard}
                  handleInsert={handleInsert}
                  clearFilters={clearFilters}
                  serviceDeskGridColumns={serviceDeskGridColumns}
                  screenConfig={screenConfig}
                  setSelectedDesks={setSelectedDesks}
                  setPageInfo={setPageInfo}
                />
              </div>
            )}
          </div>
        )}

        <ServiceDesksPageDialogs
          discardAction={discardAction}
          setDiscardAction={setDiscardAction}
          deleteTargets={deleteTargets}
          setDeleteTargets={setDeleteTargets}
          deleteRunning={deleteRunning}
          confirmDelete={confirmDelete}
        />

        {isScreenConfigModalOpen && (
          <EzEntityScreenConfigModal
            columns={screenConfigColumns}
            onToggleColumn={(colId) => {
              setColumnVisibility((prev) => ({
                ...prev,
                [colId]: prev[colId] === false ? true : false,
              }));
            }}
            density={screenConfig.grid.density}
            onDensityChange={setDensity}
            formLayout={screenConfig.form.layout}
            onFormLayoutChange={setFormLayout}
            onRestoreDefaults={restoreDefaults}
            onClose={() => setIsScreenConfigModalOpen(false)}
            initialTab="grid"
          />
        )}
      </div>
    </EzPageLayout>
  );
}

export function ServiceDesksPage() {
  return (
    <MesaSaveProvider>
      <ServiceDesksPageContent />
    </MesaSaveProvider>
  );
}

export default ServiceDesksPage;
