import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MesaSaveProvider, useMesaPending } from '../components/mesaSave';
import {
  EzAlert,
  EzEntityScreenConfigModal,
  EzEntityToolbar,
  EzPageHeader,
  EzPageLayout,
} from '../components/ds';
import { applyDynamicFilters } from '../components/ds/EzDynamicFilter';
import { UsersAccessGate } from '../components/users/UsersAccessGate';
import { UsersPageBatchBar } from '../components/users/UsersPageBatchBar';
import { userColumns } from '../components/users/UsersPageColumns';
import { UsersPageDialogs } from '../components/users/UsersPageDialogs';
import { UsersPageFilterDrawer } from '../components/users/UsersPageFilterDrawer';
import { UsersPageFormArea } from '../components/users/UsersPageFormArea';
import { UsersPageGridContent } from '../components/users/UsersPageGridContent';
import { UsersPageSearchBar } from '../components/users/UsersPageSearchBar';
import {
  FILTER_FIELDS,
  Filters,
  NO_FILTERS,
} from '../components/users/usersPageCommon';
import { useHasPermission } from '../hooks/usePermissions';
import { usePermissionGroups } from '../hooks/usePermissionGroups';
import { useTechnicalGroups } from '../hooks/useTechnicalGroups';
import { useUserScreenConfig } from '../hooks/useUserScreenConfig';
import { useAuthStore } from '../stores/authStore';
import {
  UserListItem,
  apiErrorMessage,
  useSetUsersActive,
  useUsersList,
  UsersListParams,
} from '../hooks/useUsers';

const PAGE_SIZE = 20;

// As partes visuais (busca, barra em lote, filtros, grade, formulário, diálogos e guarda de acesso)
// ficam em components/users/ e só recebem props; o estado, as consultas, a mutação em lote e os
// efeitos que coordenam as partes continuam aqui
// (issue 653, divisão da UsersPage sem mudar comportamento).
/**
 * Usuários no padrão dsgrid de Mesa e Clientes (DMTE-550): toolbar do DS, painel de filtros, colunas por
 * usuário, modo Grade/Formulário e o modelo de salvamento da Mesa. Filtros e paginação não vão para a URL,
 * como no dsgrid.
 */
function UsersPageContent() {
  const queryClient = useQueryClient();
  const canCreate = useHasPermission('CREATE_USERS');
  const canToggleActive = useHasPermission('ACTIVATE_DEACTIVATE_USERS');
  const currentUserId = useAuthStore((state) => state.user?.sub);

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [activeSavedFilterId, setActiveSavedFilterId] = useState<string | null>(
    null,
  );
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Atalho "/": foca a busca, exceto quando a tecla é texto de outro campo, combinada com Ctrl/Meta/Alt ou com diálogo aberto.
  useEffect(() => {
    if (mode !== 'list') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented
      )
        return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]',
        )
      )
        return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  // Alteração não salva pede confirmação antes de sair do formulário.
  const hasPending = useMesaPending();
  const [discardAction, setDiscardAction] = useState<(() => void) | null>(null);
  const guard = (action: () => void) =>
    hasPending ? setDiscardAction(() => action) : action();

  const {
    config,
    setColumnVisibility,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
  } = useUserScreenConfig('users', {
    grid: { columnVisibility: {}, density: 'compact' },
    form: { layout: 'CASCADE' },
    viewMode: 'GRID',
  });

  const params: UsersListParams = {
    q: filters.search.trim() || undefined,
    technicalGroupId: filters.technicalGroupId || undefined,
    permissionGroupId: filters.permissionGroupId || undefined,
    roles: filters.roles.length > 0 ? filters.roles.join(',') : undefined,
    status: filters.status === 'ALL' ? undefined : filters.status,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isError, refetch } = useUsersList(params);
  const { data: technicalGroups } = useTechnicalGroups();
  const { data: permissionGroups } = usePermissionGroups();

  const meta = data?.meta;
  const users = useMemo(
    () => applyDynamicFilters(data?.data ?? [], filters.rules, FILTER_FIELDS),
    [data, filters.rules],
  );

  /** Mudar filtro ou busca volta à página 1. */
  const change = (patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
    setActiveSavedFilterId(null);
  };
  const toggleRole = (role: string) =>
    change({
      roles: filters.roles.includes(role)
        ? filters.roles.filter((r) => r !== role)
        : [...filters.roles, role],
    });

  // Seleção da grade por posição de linha: a chave refaz a grade (e zera a seleção) quando os dados mudam de lugar.
  const [refresh, setRefresh] = useState(0);
  const gridKey = JSON.stringify([
    params,
    filters.rules,
    config.grid.columnVisibility,
    refresh,
  ]);
  const [selection, setSelection] = useState<{
    key: string;
    rows: UserListItem[];
  }>({ key: '', rows: [] });
  const selected = selection.key === gridKey ? selection.rows : [];

  const [batch, setBatch] = useState<boolean | null>(null); // active a aplicar, quando há confirmação aberta
  // Avisos preventivos do lote; o servidor continua recusando (ConflictException) e a mensagem dele é exibida.
  const includesSelf = selected.some((u) => u.id === currentUserId);
  const includesAdmin = selected.some((u) => u.role === 'ADMIN');
  const [batchError, setBatchError] = useState<string | null>(null);
  const setUsersActive = useSetUsersActive();
  const confirmBatch = () => {
    if (batch === null) return;
    const active = batch;
    setBatch(null);
    setBatchError(null);
    setUsersActive.mutate(
      { ids: selected.map((u) => u.id), active },
      {
        onSuccess: () => setRefresh((n) => n + 1),
        onError: (error) => setBatchError(apiErrorMessage(error)),
      },
    );
  };

  const openUser = (id: string) => {
    setSelectedUserId(id);
    setMode('form');
  };
  const startNew = () => {
    setSelectedUserId(null);
    setMode('form');
  };
  const backToList = () => {
    setMode('list');
    setSelectedUserId(null);
  };

  const columns = userColumns((id) => guard(() => openUser(id)));
  const screenColumns = columns.map((c) => ({
    id: c.id ?? '',
    label: typeof c.header === 'string' ? c.header : (c.id ?? ''),
    isVisible: config.grid.columnVisibility[c.id ?? ''] !== false,
  }));

  const hasActiveFilters =
    JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  const total = meta?.total ?? 0;
  const first = (page - 1) * PAGE_SIZE;
  // Regra dinâmica ativa (com valor, ou vazio/não vazio) filtra só a página carregada: o total do servidor não vale.
  const hasDynamicRules = filters.rules.some(
    (rule) =>
      rule.operator === 'empty' ||
      rule.operator === 'notEmpty' ||
      rule.value.trim() !== '',
  );
  const loadedCount = data?.data.length ?? 0;
  const recordCountText =
    mode === 'form' && selectedUserId
      ? `1 de ${total}`
      : hasDynamicRules
        ? `${users.length} de ${loadedCount} nesta página`
        : `${users.length === 0 ? 0 : first + 1} - ${first + users.length} de ${total}`;

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title={
            mode === 'form' && !selectedUserId ? 'Novo usuário' : 'Usuários'
          }
          showBackButton={mode === 'form'}
          onBack={() => guard(backToList)}
        />
      }
    >
      <div className="flex flex-col overflow-hidden rounded-[10px] border border-gray-200 bg-surface shadow-xs">
        <EzEntityToolbar
          viewMode={mode === 'list' ? 'GRID' : 'FORM'}
          onToggleViewMode={(next) =>
            guard(() => {
              if (next === 'GRID') return backToList();
              const target = selected[0] ?? users[0];
              if (target) openUser(target.id);
              else if (canCreate) startNew();
            })
          }
          onInsert={canCreate ? () => guard(startNew) : undefined}
          insertAriaLabel="Novo usuário"
          insertTooltip="Novo usuário"
          isFilterOpen={isFilterOpen}
          onToggleFilter={
            mode === 'list' ? () => setIsFilterOpen((open) => !open) : undefined
          }
          onRefresh={() =>
            void queryClient.invalidateQueries({ queryKey: ['users'] })
          }
          onOpenGridConfig={() => setIsConfigOpen(true)}
          onOpenScreenConfig={() => setIsConfigOpen(true)}
          recordCountText={recordCountText}
        />

        {mode === 'form' && (
          <UsersPageFormArea
            selectedUserId={selectedUserId}
            setSelectedUserId={setSelectedUserId}
          />
        )}

        {mode === 'list' && (
          <>
            <UsersPageSearchBar
              searchRef={searchRef}
              filters={filters}
              change={change}
              hasDynamicRules={hasDynamicRules}
              users={users}
              loadedCount={loadedCount}
            />
            {canToggleActive && (
              <UsersPageBatchBar
                selected={selected}
                setUsersActive={setUsersActive}
                setBatch={setBatch}
              />
            )}
            {batchError && (
              <div className="p-3">
                <EzAlert variant="error">{batchError}</EzAlert>
              </div>
            )}

            <div className="relative flex min-h-[420px] flex-1 overflow-hidden">
              <UsersPageFilterDrawer
                isFilterOpen={isFilterOpen}
                setIsFilterOpen={setIsFilterOpen}
                change={change}
                config={config}
                activeSavedFilterId={activeSavedFilterId}
                setActiveSavedFilterId={setActiveSavedFilterId}
                setFilters={setFilters}
                setPage={setPage}
                saveFilter={saveFilter}
                deleteFilter={deleteFilter}
                filters={filters}
                toggleRole={toggleRole}
                technicalGroups={technicalGroups}
                permissionGroups={permissionGroups}
              />

              <UsersPageGridContent
                isLoading={isLoading}
                isError={isError}
                refetch={refetch}
                users={users}
                hasActiveFilters={hasActiveFilters}
                change={change}
                canCreate={canCreate}
                guard={guard}
                startNew={startNew}
                gridKey={gridKey}
                columns={columns}
                config={config}
                setSelection={setSelection}
                meta={meta}
                page={page}
                setPage={setPage}
              />
            </div>
          </>
        )}
      </div>

      <UsersPageDialogs
        discardAction={discardAction}
        setDiscardAction={setDiscardAction}
        batch={batch}
        setBatch={setBatch}
        selected={selected}
        confirmBatch={confirmBatch}
        includesSelf={includesSelf}
        includesAdmin={includesAdmin}
      />

      {isConfigOpen && (
        <EzEntityScreenConfigModal
          columns={screenColumns}
          onToggleColumn={(id) =>
            setColumnVisibility((prev) => ({
              ...prev,
              [id]: prev[id] === false,
            }))
          }
          density={config.grid.density}
          onDensityChange={setDensity}
          formLayout={config.form.layout}
          onFormLayoutChange={setFormLayout}
          onRestoreDefaults={restoreDefaults}
          onClose={() => setIsConfigOpen(false)}
          initialTab="grid"
        />
      )}
    </EzPageLayout>
  );
}

export function UsersPage() {
  return (
    <UsersAccessGate>
      <MesaSaveProvider>
        <UsersPageContent />
      </MesaSaveProvider>
    </UsersAccessGate>
  );
}

export default UsersPage;
