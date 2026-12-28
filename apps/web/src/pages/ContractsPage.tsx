import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Contract,
  useContract,
  useContractOrganizations,
  useContracts,
  useDeleteContract,
  useSaveContract,
} from '../hooks/useContracts';
import { useHasPermission } from '../hooks/usePermissions';
import {
  EzDialog,
  EzButton,
  EzEntityScreenConfigModal,
  EzEntityToolbar,
  EzPageHeader,
  EzPageLayout,
} from '../components/ds';
import { applyDynamicFilters } from '../components/ds/EzDynamicFilter';
import type { EzDynamicFilterRule } from '../components/ds/EzDynamicFilter';
import { useUserScreenConfig } from '../hooks/useUserScreenConfig';
import {
  CONTRACT_FILTER_FIELDS,
  CONTRACT_SCREEN_CONFIG_BASE_COLUMNS,
  CONTRACT_SCREEN_CONFIG_FINANCIAL_COLUMNS,
} from '../components/contracts/ContractsFilterFields';
import { extractErrorMessage } from '../components/contracts/contractsPageErrors';
import { ContractsFormPanel } from '../components/contracts/ContractsFormPanel';
import { ContractsFilterDrawer } from '../components/contracts/ContractsFilterDrawer';
import { ContractsListArea } from '../components/contracts/ContractsListArea';
import {
  ContractsDeleteDialog,
  type ContractsDeleteDialogState,
} from '../components/contracts/ContractsDeleteDialog';

export function ContractsPage() {
  // #556 Lote 4c: com a flag ligada, usa permissões; sem flag usa role (retrocompatível).
  // Consultar e gerir são chaves diferentes: o Atendente consulta, mas a API recusa que ele grave (#900).
  const canManage = useHasPermission('MANAGE_CONTRACTS');
  const canSeeAdminContracts = useHasPermission('VIEW_CONTRACTS_ADMIN');
  const canSeeClientContracts = useHasPermission('VIEW_CONTRACTS_CLIENT');
  const showFinancial = canSeeAdminContracts || canSeeClientContracts;
  const queryClient = useQueryClient();
  // Sankhya parity (mesmo padrão de OrganizationsPage/ServiceDesksPage):
  // alternância Modo Grade (lista) / Modo Formulário (página cheia), sem
  // modal. `editing`/`creating` continuam distinguindo, dentro do modo
  // formulário, criação de um novo registro vs. visualização/edição de um
  // existente.
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [selectedContractId, setSelectedContractId] = useState<string | null>(
    null,
  );
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [selectedContracts, setSelectedContracts] = useState<Contract[]>([]);
  // A grade guarda as linhas marcadas por posição e não aceita seleção de fora: para zerar a barra e as
  // caixas ao mesmo tempo, a grade remonta quando esta chave muda.
  const [gridKey, setGridKey] = useState(0);
  const [deleteDialog, setDeleteDialog] =
    useState<ContractsDeleteDialogState | null>(null);
  // O formulário avisa quando tem alteração não salva; sair dele passa por confirmFormExit.
  const [formDirty, setFormDirty] = useState(false);
  const [pendingExit, setPendingExit] = useState<(() => void) | null>(null);
  const contracts = useContracts('');
  const detail = useContract(selectedContractId);
  const organizations = useContractOrganizations(
    canManage && (creating || editing),
  );
  const save = useSaveContract();
  const deleteContract = useDeleteContract();

  // Padrão Sankhya (parity com Clientes/Parceiros): painel de filtros lateral
  // com filtro dinâmico por coluna e filtros salvos, além da configuração de
  // tela (colunas/densidade) por usuário.
  const {
    config: screenConfig,
    setColumnVisibility,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
  } = useUserScreenConfig('contracts', {
    // Hora excedente e Reajuste ficam a um clique na configuração; fora do padrão para a grade caber a 1440 px.
    grid: {
      columnVisibility: { excessHourlyRate: false, adjustmentDate: false },
      density: 'compact',
    },
    form: { layout: 'CASCADE' },
    viewMode: 'GRID',
  });

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [isScreenConfigModalOpen, setIsScreenConfigModalOpen] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<
    'ALL' | 'ACTIVE' | 'INACTIVE'
  >('ALL');
  const [dynamicRules, setDynamicRules] = useState<EzDynamicFilterRule[]>([]);
  const [activeSavedFilterId, setActiveSavedFilterId] = useState<string | null>(
    null,
  );

  const filteredContracts = useMemo(() => {
    const base = (contracts.data ?? []).filter((contract) => {
      if (filterStatus === 'ACTIVE' && !contract.active) return false;
      if (filterStatus === 'INACTIVE' && contract.active) return false;
      if (filterSearch.trim()) {
        const query = filterSearch.toLowerCase().trim();
        const matchesName = (contract.name || '').toLowerCase().includes(query);
        const matchesOrganization = (contract.organization?.name || '')
          .toLowerCase()
          .includes(query);
        if (!matchesName && !matchesOrganization) return false;
      }
      return true;
    });
    return applyDynamicFilters(base, dynamicRules, CONTRACT_FILTER_FIELDS);
  }, [contracts.data, filterStatus, filterSearch, dynamicRules]);

  // Busca, status e cada regra completa contam como um filtro (a regra vazia não filtra nada).
  const activeFilterCount =
    (filterSearch.trim() ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0) +
    dynamicRules.filter(
      (rule) =>
        rule.operator === 'empty' ||
        rule.operator === 'notEmpty' ||
        rule.value.trim() !== '',
    ).length;

  const screenConfigColumns = useMemo(() => {
    const base = showFinancial
      ? [
          ...CONTRACT_SCREEN_CONFIG_BASE_COLUMNS,
          ...CONTRACT_SCREEN_CONFIG_FINANCIAL_COLUMNS,
        ]
      : CONTRACT_SCREEN_CONFIG_BASE_COLUMNS;
    return base.map((column) => ({
      ...column,
      isVisible: screenConfig.grid.columnVisibility[column.id] !== false,
    }));
  }, [showFinancial, screenConfig.grid.columnVisibility]);

  const clearSelection = () => {
    if (selectedContracts.length === 0) return;
    setSelectedContracts([]);
    setGridKey((key) => key + 1);
  };

  // Marcar linhas e filtrar são ações separadas: a linha marcada que o filtro esconde não pode continuar
  // valendo na barra (o Excluir agiria sobre algo que o usuário não vê).
  const changeFilter = (apply: () => void) => {
    apply();
    clearSelection();
  };

  const clearFilters = () =>
    changeFilter(() => {
      setFilterSearch('');
      setFilterStatus('ALL');
      setDynamicRules([]);
      setActiveSavedFilterId(null);
    });

  const handleDelete = () => {
    if (selectedContracts.length === 0) return;
    setDeleteDialog({
      targets: selectedContracts,
      failures: [],
      running: false,
    });
  };

  const confirmDelete = async () => {
    if (!deleteDialog) return;
    const { targets } = deleteDialog;
    setDeleteDialog({ ...deleteDialog, running: true });
    const results = await Promise.allSettled(
      targets.map((contract) => deleteContract.mutateAsync(contract.id)),
    );
    const failures = targets.flatMap((contract, i) => {
      const result = results[i];
      return result.status === 'rejected'
        ? [
            {
              contract,
              message: extractErrorMessage(
                result.reason,
                'Não foi possível excluir o contrato. Tente novamente.',
              ),
            },
          ]
        : [];
    });
    const failedIds = new Set(failures.map((f) => f.contract.id));
    const deletedIds = new Set(
      targets.filter((c) => !failedIds.has(c.id)).map((c) => c.id),
    );
    setSelectedContracts((prev) => prev.filter((c) => !deletedIds.has(c.id)));
    setDeleteDialog(
      failures.length === 0
        ? null
        : {
            targets: failures.map((f) => f.contract),
            failures,
            running: false,
          },
    );
  };

  const retrying = (deleteDialog?.failures.length ?? 0) > 0;

  // Voltar, Cancelar, Anterior/Próximo e Grade trocam ou fecham o registro: com alteração não salva pedem
  // confirmação antes; sem alteração seguem direto.
  const confirmFormExit = (leave: () => void) => {
    if (mode === 'form' && formDirty && (creating || editing)) {
      setPendingExit(() => leave);
    } else {
      leave();
    }
  };

  const openDetail = (id: string) => {
    setFormDirty(false);
    const idx = filteredContracts.findIndex((contract) => contract.id === id);
    if (idx !== -1) {
      setFocusedIndex(idx);
      setSelectedContracts([filteredContracts[idx]]);
    }
    setEditing(false);
    setCreating(false);
    setSelectedContractId(id);
    setMode('form');
  };

  const backToList = () => {
    // openDetail usa a seleção como foco de Anterior/Próximo; ao voltar ela não vale como marcação.
    setSelectedContracts([]);
    setFormDirty(false);
    setMode('list');
    setSelectedContractId(null);
    setEditing(false);
    setCreating(false);
    save.reset();
  };

  const insert = () => {
    setFormDirty(false);
    save.reset();
    setCreating(true);
    setEditing(false);
    setSelectedContractId(null);
    setMode('form');
  };

  // Já criando, "Novo" mantém o mesmo formulário (a chave não muda): nada a descartar.
  const handleInsert = () => (creating ? insert() : confirmFormExit(insert));

  const goPrevious = () => {
    if (focusedIndex > 0) {
      const newIdx = focusedIndex - 1;
      setFocusedIndex(newIdx);
      const target = filteredContracts[newIdx];
      if (target) {
        setSelectedContracts([target]);
        if (mode === 'form' && selectedContractId) {
          openDetail(target.id);
        }
      }
    }
  };

  const goNext = () => {
    if (focusedIndex < filteredContracts.length - 1) {
      const newIdx = focusedIndex + 1;
      setFocusedIndex(newIdx);
      const target = filteredContracts[newIdx];
      if (target) {
        setSelectedContracts([target]);
        if (mode === 'form' && selectedContractId) {
          openDetail(target.id);
        }
      }
    }
  };

  // Só navega de verdade (e descarta) quando há um registro aberto; criando, Anterior/Próximo só movem o foco.
  const handlePrevious = () =>
    selectedContractId ? confirmFormExit(goPrevious) : goPrevious();
  const handleNext = () =>
    selectedContractId ? confirmFormExit(goNext) : goNext();

  const saved = () => {
    backToList();
  };

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title={
            mode === 'form'
              ? creating
                ? 'Novo contrato'
                : detail.data?.name || 'Detalhes do contrato'
              : 'Contratos'
          }
          showBackButton={mode === 'form'}
          onBack={() => confirmFormExit(backToList)}
          actions={
            canManage &&
            mode === 'form' &&
            !creating &&
            !editing &&
            detail.data ? (
              <EzButton
                label="Editar contrato"
                onClick={() => {
                  save.reset();
                  setEditing(true);
                }}
              />
            ) : undefined
          }
        />
      }
    >
      <div className="space-y-6">
        <div className="bg-white rounded-[10px] border border-gray-200 overflow-hidden shadow-xs flex flex-col">
          <EzEntityToolbar
            viewMode={mode === 'list' ? 'GRID' : 'FORM'}
            onToggleViewMode={(nextMode) => {
              if (nextMode === 'FORM') {
                const active =
                  selectedContracts[0] ??
                  filteredContracts[focusedIndex] ??
                  filteredContracts[0];
                if (active) {
                  openDetail(active.id);
                } else {
                  handleInsert();
                }
              } else {
                confirmFormExit(backToList);
              }
            }}
            isFilterOpen={isFilterPanelOpen}
            onToggleFilter={() => setIsFilterPanelOpen((prev) => !prev)}
            onRefresh={() => {
              void queryClient.invalidateQueries({ queryKey: ['contracts'] });
            }}
            onInsert={canManage ? handleInsert : undefined}
            insertAriaLabel="Novo contrato"
            insertTooltip="Novo contrato"
            hasPrevious={focusedIndex > 0}
            onPrevious={handlePrevious}
            hasNext={focusedIndex < filteredContracts.length - 1}
            onNext={handleNext}
            selectedCount={mode === 'list' ? selectedContracts.length : 0}
            onDelete={canManage ? handleDelete : undefined}
            onOpenScreenConfig={() => setIsScreenConfigModalOpen(true)}
            recordCountText={
              mode === 'form' && selectedContractId
                ? `${focusedIndex >= 0 ? focusedIndex + 1 : 1} de ${filteredContracts.length}`
                : undefined
            }
          />

          {mode === 'form' && (
            <ContractsFormPanel
              selectedContractId={selectedContractId}
              detail={detail}
              organizations={organizations}
              save={save}
              canManage={canManage}
              creating={creating}
              editing={editing}
              showFinancial={showFinancial}
              setFormDirty={setFormDirty}
              confirmFormExit={confirmFormExit}
              backToList={backToList}
              saved={saved}
            />
          )}

          {mode === 'list' && (
            <div className="relative flex flex-1 overflow-hidden min-h-[420px]">
              <ContractsFilterDrawer
                isFilterPanelOpen={isFilterPanelOpen}
                setIsFilterPanelOpen={setIsFilterPanelOpen}
                clearFilters={clearFilters}
                screenConfig={screenConfig}
                saveFilter={saveFilter}
                deleteFilter={deleteFilter}
                activeSavedFilterId={activeSavedFilterId}
                setActiveSavedFilterId={setActiveSavedFilterId}
                changeFilter={changeFilter}
                filterSearch={filterSearch}
                setFilterSearch={setFilterSearch}
                filterStatus={filterStatus}
                setFilterStatus={setFilterStatus}
                dynamicRules={dynamicRules}
                setDynamicRules={setDynamicRules}
              />

              <ContractsListArea
                filterSearch={filterSearch}
                setFilterSearch={setFilterSearch}
                changeFilter={changeFilter}
                activeFilterCount={activeFilterCount}
                clearFilters={clearFilters}
                gridKey={gridKey}
                filteredContracts={filteredContracts}
                contracts={contracts}
                showFinancial={showFinancial}
                openDetail={openDetail}
                setSelectedContracts={setSelectedContracts}
                screenConfig={screenConfig}
              />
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
            initialTab="grid"
          />
        )}
        {pendingExit && (
          <EzDialog
            open
            variant="warning"
            title="Descartar alterações?"
            message="As alterações feitas neste contrato ainda não foram salvas e serão perdidas."
            confirmLabel="Descartar"
            cancelLabel="Continuar editando"
            onConfirm={() => {
              const leave = pendingExit;
              setPendingExit(null);
              leave();
            }}
            onCancel={() => setPendingExit(null)}
          />
        )}
        {deleteDialog && (
          <ContractsDeleteDialog
            deleteDialog={deleteDialog}
            retrying={retrying}
            confirmDelete={confirmDelete}
            setDeleteDialog={setDeleteDialog}
          />
        )}
      </div>
    </EzPageLayout>
  );
}
