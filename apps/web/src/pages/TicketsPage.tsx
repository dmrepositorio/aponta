import { CustomerTicketTracker } from '../components/tickets/CustomerTicketTracker';
import { TicketProfileFilters } from '../components/tickets/TicketProfileFilters';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TicketListPagination } from '../components/tickets/TicketListPagination';
import { TicketList } from '../components/tickets/TicketList';
import { TicketKanban } from '../components/tickets/TicketKanban';
import {
  TicketActiveFilters,
  hasActiveFilters,
  type ActiveFilterKey,
} from '../components/tickets/TicketActiveFilters';
import { TicketShortcuts } from '../components/tickets/TicketShortcuts';
import {
  TicketsHeader,
  type TicketsViewMode,
} from '../components/tickets/TicketsHeader';
import { EzAlert, EzButton, EzSpinner } from '../components/ds';
import { useTicketFilterNames } from '../hooks/useTicketFilterNames';
import type { TicketFiltersInput } from '../hooks/useTickets';
import {
  TicketColumnFilterProvider,
  TicketColumnFilterSummary,
} from '../components/tickets/TicketColumnFilters';
import { useTickets, fetchTicketColumnValues } from '../hooks/useTickets';
import { useAuthStore, type Role } from '../stores/authStore';
import { useOpenInTab } from '../contexts/TabsContext';
import {
  filtersToSearchParams,
  parseFiltersFromSearchParams,
} from '../lib/ticketFilterParams';

/** 403 é falta de permissão; o resto (rede, 5xx) é falha de carga que vale tentar de novo. */
function loadErrorMessage(error: unknown): string {
  const status = (error as { response?: { status?: number } } | null)?.response
    ?.status;
  return status === 403
    ? 'Você não tem permissão para ver estes chamados.'
    : 'Falha ao carregar os chamados. Verifique a conexão e tente novamente.';
}

const countLabel = (total: number) =>
  `${total} ${total === 1 ? 'chamado' : 'chamados'}`;

const profileTitles: Record<Role, string> = {
  AGENT: 'Fila de atendimento',
  AGENT_MASTER: 'Atendimento da equipe',
  CLIENT: 'Minhas solicitações',
  CLIENT_MASTER: 'Chamados da empresa',
  ADMIN: 'Chamados',
};

export function TicketsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<TicketFiltersInput>(() =>
    parseFiltersFromSearchParams(searchParams),
  );
  const {
    data,
    isLoading,
    isError,
    error,
    isFetching,
    isPlaceholderData,
    refetch,
  } = useTickets(filters, true);
  const filterNames = useTicketFilterNames(filters);
  const user = useAuthStore((state) => state.user);
  const isClient = user?.role === 'CLIENT';
  const openInTab = useOpenInTab();
  const [tracking, setTracking] = useState(
    () => isClient && searchParams.get('acompanhar') === '1',
  );
  const showTracker = isClient && tracking;

  // One-way sync: filters state -> URL, so every change the user makes via
  // Busca avançada/pagination stays reflected in a shareable, bookmarkable
  // URL and survives a back-button navigation. `replace` avoids piling up
  // a history entry per filter tweak.
  useEffect(() => {
    // Sem a visualização explícita, recarregar a lista volta ao Kanban do atendente.
    const params = filtersToSearchParams(filters);
    if (showTracker) params.set('acompanhar', '1');
    const view = searchParams.get('view');
    if (view === 'list' || view === 'kanban') params.set('view', view);
    setSearchParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, showTracker]);

  // Agentes default to Kanban, Clientes default to Lista; modo fica na URL
  // (?view=list|kanban, D3) para ser bookmarkable como os filtros.
  const [viewMode, setViewMode] = useState<TicketsViewMode>(() => {
    const fromUrl = searchParams.get('view');
    if (fromUrl === 'list' || fromUrl === 'kanban') return fromUrl;
    return isClient || user?.role === 'CLIENT_MASTER' ? 'list' : 'kanban';
  });

  // Only writes `?view=` once `viewMode` actually CHANGES from what this
  // effect last saw — never on mount, where it still equals the value
  // `viewMode`'s own lazy initializer above already read from the URL (or
  // picked as the role default). A plain "first render" boolean ref is NOT
  // enough here: React 18 StrictMode (apps/web/src/main.tsx) double-invokes
  // effects on the initial mount commit, which would flip a one-shot flag
  // on the first invocation and then fall through to the write on the
  // immediate second one — reintroducing `?view=` on a bare `/` URL and
  // breaking `toHaveURL('/')` right after login (auth/dashboard/tickets
  // e2e specs). Comparing against the last-seen VALUE is idempotent across
  // that double-invoke, since the value never changed between the two.
  const lastSyncedViewMode = useRef(viewMode);
  useEffect(() => {
    if (lastSyncedViewMode.current === viewMode) {
      return;
    }
    lastSyncedViewMode.current = viewMode;
    const params = new URLSearchParams(searchParams);
    if (params.get('view') !== viewMode) {
      params.set('view', viewMode);
      setSearchParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Sync: se client, trava em list
  useEffect(() => {
    if (isClient && viewMode === 'kanban') {
      setViewMode('list');
    }
  }, [isClient, viewMode]);

  // A mesa já mudou. Cartões provisórios poderiam ser movidos para os estágios da mesa nova.
  const pendingBoard = viewMode === 'kanban' && isPlaceholderData;
  const result = pendingBoard ? undefined : data;
  const tickets = result?.data ?? [];
  const meta = result?.meta;
  const currentPage = filters.page ?? 1;
  // Um link salvo pode apontar além da última página após uma exclusão.
  // O cache provisório ainda descreve a consulta anterior.
  const lastPage = Math.max(meta?.totalPages ?? 1, 1);
  const beyondLastPage =
    viewMode === 'list' &&
    meta?.page === currentPage &&
    currentPage > lastPage &&
    !isPlaceholderData &&
    !isFetching &&
    !isError;
  useEffect(() => {
    if (beyondLastPage) setFilters((prev) => ({ ...prev, page: lastPage }));
  }, [beyondLastPage, lastPage]);
  const foundCount = meta?.total ?? tickets.length;

  const changeColumns = (columnFilters: TicketFiltersInput['columnFilters']) =>
    setFilters((prev) => ({ ...prev, columnFilters, page: 1 }));
  const resetFilters = () =>
    setFilters((prev) => ({
      limit: prev.limit,
      sortBy: prev.sortBy,
      sortDir: prev.sortDir,
    }));
  const removeFilter = (key: ActiveFilterKey) =>
    setFilters((prev) => {
      const next: TicketFiltersInput = { ...prev, page: 1 };
      if (key === 'period') {
        delete next.dateFrom;
        delete next.dateTo;
        delete next.dateField;
      } else {
        delete next[key];
      }
      return next;
    });

  return (
    <div className="space-y-4">
      <TicketsHeader
        title={user?.role ? profileTitles[user.role] : undefined}
        isClient={isClient}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        search={filters.search ?? ''}
        onSearchChange={(search) =>
          setFilters((prev) => ({
            ...prev,
            search: search || undefined,
            page: 1,
          }))
        }
        onOpenAdvancedSearch={(text) => {
          // O usuário pode abrir o formulário antes do debounce da busca rápida.
          const params = filtersToSearchParams(
            text === (filters.search ?? '')
              ? filters
              : { ...filters, search: text, page: 1 },
          );
          params.set('view', viewMode);
          openInTab(`/tickets/search?${params}`, 'Busca avançada');
        }}
        isSearching={isFetching}
        total={isFetching || isError ? undefined : meta?.total}
      />

      {/* Anuncia o resultado a leitores de tela quando a busca ou os filtros mudam a contagem. */}
      {!isLoading && !isError && (
        <p role="status" aria-live="polite" className="sr-only">
          {foundCount}{' '}
          {foundCount === 1 ? 'chamado encontrado' : 'chamados encontrados'}
        </p>
      )}

      <TicketProfileFilters
        role={user?.role}
        filters={filters}
        select={setFilters}
        list={viewMode === 'list'}
      >
        {viewMode === 'list' && (
          <TicketShortcuts
            role={user?.role}
            status={filters.status}
            closedOnly={filters.closedOnly}
            mine={filters.mine}
            unassigned={filters.unassigned}
            overdue={filters.overdue}
            paused={filters.paused}
            onSelect={(patch) =>
              setFilters((prev) => ({ ...prev, ...patch, page: 1 }))
            }
          />
        )}
      </TicketProfileFilters>
      {isClient && (
        <button
          type="button"
          aria-pressed={showTracker}
          onClick={() => setTracking(!tracking)}
          className="ez-focus min-h-11 rounded-control bg-brand-50 px-4 text-[13px] font-medium text-brand-800 hover:bg-brand-100 max-sm:w-full"
        >
          {showTracker ? 'Ver lista' : 'Acompanhar'}
        </button>
      )}
      {viewMode === 'list' && (
        <TicketActiveFilters
          filters={filters}
          onReset={resetFilters}
          onRemove={removeFilter}
          names={filterNames}
        />
      )}

      <TicketColumnFilterSummary
        filters={filters.columnFilters}
        onChange={changeColumns}
      />
      {isLoading || beyondLastPage ? (
        <div className="flex justify-center py-8">
          <EzSpinner label="Carregando chamados…" />
        </div>
      ) : isError ? (
        <EzAlert
          variant="error"
          action={
            <EzButton
              variant="secondary"
              size="small"
              label="Tentar novamente"
              loading={isFetching}
              onClick={() => void refetch()}
            />
          }
        >
          {loadErrorMessage(error)}
        </EzAlert>
      ) : viewMode === 'kanban' ? (
        <div aria-busy={isFetching} className="space-y-3">
          {/* O Kanban recebe só a primeira página; avisa quando há mais chamados do que os exibidos. */}
          {meta && meta.total > tickets.length ? (
            <EzAlert variant="info">
              Mostrando {tickets.length} de {meta.total} chamados, refine os
              filtros.
            </EzAlert>
          ) : (
            meta && <p className="sr-only">{countLabel(meta.total)}</p>
          )}
          <TicketKanban
            tickets={tickets}
            isLoading={isLoading || pendingBoard}
            isError={isError}
            initialServiceDeskId={filters.serviceDeskId}
            onDeskChange={(desk) =>
              setFilters((prev) => ({
                ...prev,
                serviceDeskId: desk || undefined,
                stageId: undefined,
                page: 1,
              }))
            }
          />
        </div>
      ) : (
        /* ================= LIST VIEW (MODO LISTA) ================= */
        <div
          aria-busy={isFetching}
          className={isPlaceholderData ? 'space-y-4 opacity-60' : 'space-y-4'}
        >
          <TicketColumnFilterProvider
            filters={filters.columnFilters}
            load={(column) => fetchTicketColumnValues(filters, column)}
            onChange={changeColumns}
          >
            {showTracker && tickets.length > 0 ? (
              <CustomerTicketTracker
                tickets={tickets}
                partial={(meta?.total ?? 0) > tickets.length}
              />
            ) : (
              <TicketList
                tickets={tickets}
                isLoading={isLoading}
                hasFilters={
                  hasActiveFilters(filters) || Boolean(filters.columnFilters)
                }
                onResetFilters={resetFilters}
                totalPages={meta?.totalPages}
                sortBy={filters.sortBy}
                sortDir={filters.sortDir}
                onSortChange={(sortBy, sortDir) =>
                  setFilters((prev) => ({ ...prev, sortBy, sortDir, page: 1 }))
                }
              />
            )}
          </TicketColumnFilterProvider>
          {meta && (
            <TicketListPagination
              meta={meta}
              page={currentPage}
              busy={isPlaceholderData}
              onChange={(page, limit) =>
                setFilters((prev) => ({
                  ...prev,
                  page,
                  limit: limit === 20 ? undefined : limit,
                }))
              }
            />
          )}
        </div>
      )}
    </div>
  );
}

export default TicketsPage;
