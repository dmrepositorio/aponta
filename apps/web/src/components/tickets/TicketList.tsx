import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Ticket } from '../../hooks/useTickets';
import { EzSpinner, resolveGridVisibility } from '../ds';
import { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import { useOpenInTab } from '../../contexts/TabsContext';
import { useAuthStore } from '../../stores/authStore';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { ticketPath, ticketTabTitle } from './TicketListCells';
import {
  COLUMNS,
  DEFAULT_COLUMN_VISIBILITY,
  GROUP_OPTIONS,
} from './ticketListColumns';
import { TicketListToolbar } from './TicketListToolbar';
import { TicketListEmptyState } from './TicketListEmptyState';
import { TicketListCards } from './TicketListCards';
import { TicketListTable } from './TicketListTable';

/** Abaixo de 640 px (breakpoint `sm`) a Lista troca a tabela de colunas por cartões. */
const NARROW_QUERY = '(max-width: 639px)';

interface TicketListProps {
  tickets: Ticket[];
  isLoading: boolean;
  /** Used only to render the R1 grouping-caveat note (grouping only sees the current page). */
  totalPages?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (
    sortBy: string | undefined,
    sortDir: 'asc' | 'desc' | undefined,
  ) => void;
  /** Há filtro ativo na tela: o vazio vira "nenhum resultado" com "Redefinir filtros", em vez de "nenhum chamado ainda". */
  hasFilters?: boolean;
  onResetFilters?: () => void;
}

export function TicketList(props: TicketListProps) {
  const preferences = useUserScreenConfig('tickets-list', {
    groupBy: 'none',
    grid: { columnVisibility: DEFAULT_COLUMN_VISIBILITY, density: 'compact' },
  });
  return <TicketListView {...props} preferences={preferences} />;
}

type ListPreferences = Pick<
  ReturnType<typeof useUserScreenConfig>,
  | 'config'
  | 'isLoading'
  | 'setGroupBy'
  | 'setColumnVisibility'
  | 'setColumnOrder'
  | 'resetColumns'
  | 'setColumnSizing'
>;

// Uma preferência antiga pode trazer IDs repetidos, removidos ou de outro perfil.
function orderColumns(allowed: typeof COLUMNS, saved: string[] = []) {
  const remaining = new Map(allowed.map((column) => [column.id, column]));
  const ordered = [];
  for (const id of saved) {
    const column = remaining.get(id);
    if (!column) continue;
    ordered.push(column);
    remaining.delete(id);
  }
  return [...ordered, ...remaining.values()];
}

export function TicketListView({
  preferences,
  tickets,
  isLoading,
  totalPages,
  sortBy: initialSortBy,
  sortDir: initialSortDir,
  onSortChange,
  hasFilters = false,
  onResetFilters,
}: TicketListProps & { preferences: ListPreferences }) {
  const openInTab = useOpenInTab();
  const role = useAuthStore((state) => state.user?.role);
  const isStaff =
    role === 'ADMIN' || role === 'AGENT_MASTER' || role === 'AGENT';
  const {
    config,
    isLoading: isConfigLoading,
    setGroupBy,
    setColumnVisibility,
    setColumnOrder,
  } = preferences;
  const allowed = isStaff ? COLUMNS : COLUMNS.filter((col) => !col.staffOnly);
  const columns = orderColumns(allowed, config.grid.columnOrder);
  // Os grupos nascem expandidos: guarda só os que o usuário recolheu.
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    new Set(),
  );
  const [isColumnMenuOpen, setIsColumnMenuOpen] = useState(false);
  const columnMenuRef = useRef<HTMLDivElement>(null);
  const columnButtonRef = useRef<HTMLButtonElement>(null);
  const isNarrow = useMediaQuery(NARROW_QUERY);

  useEscapeLayer(() => {
    setIsColumnMenuOpen(false);
    columnButtonRef.current?.focus();
  }, isColumnMenuOpen && !isNarrow);

  useEffect(() => {
    if (!isColumnMenuOpen) return undefined;
    const closeOutside = (event: Event) => {
      if (columnMenuRef.current?.contains(event.target as Node)) return;
      setIsColumnMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    // No blur, o foco ainda pode estar no body e a camada de Esc o devolveria ao botão.
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [isColumnMenuOpen]);
  const [sort, setSort] = useState<{ field?: string; dir: 'asc' | 'desc' }>({
    field: initialSortBy,
    dir: initialSortDir ?? 'asc',
  });

  const handleSortClick = (field: string) => {
    const nextDir: 'asc' | 'desc' =
      sort.field === field && sort.dir === 'asc' ? 'desc' : 'asc';
    setSort({ field, dir: nextDir });
    onSortChange?.(field, nextDir);
  };

  const sortableColumns = columns.filter((col) => col.sortField);
  const handleSortFieldChange = (field: string) => {
    if (!field) {
      setSort({ dir: 'asc' });
      onSortChange?.(undefined, undefined);
      return;
    }
    setSort((prev) => ({ field, dir: prev.dir }));
    onSortChange?.(field, sort.dir);
  };
  const handleSortDirChange = (dir: 'asc' | 'desc') => {
    if (!sort.field) return;
    setSort({ field: sort.field, dir });
    onSortChange?.(sort.field, dir);
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // O "Agrupar por" mudaria a lista já desenhada: espera a leitura da preferência.
  if (isLoading || isConfigLoading) {
    return (
      <div className="flex justify-center py-8">
        <EzSpinner label="Carregando chamados…" />
      </div>
    );
  }

  const visibility = resolveGridVisibility(
    columns,
    config.grid.columnVisibility,
    'number',
  );
  const visibleColumns = columns.filter((col) => visibility[col.id] !== false);
  function reorderVisible(ids: string[]) {
    // Reordenar apenas os espaços visíveis mantém os ocultos na posição escolhida.
    const visible = new Set(ids);
    let index = 0;
    setColumnOrder(
      columns.map((col) => (visible.has(col.id) ? ids[index++] : col.id)),
    );
  }

  const groupOption =
    GROUP_OPTIONS.find((g) => g.id === config.groupBy) ?? GROUP_OPTIONS[0];
  const isGrouped = groupOption.id !== 'none';

  const groups = isGrouped
    ? tickets.reduce<Map<string, Ticket[]>>((acc, ticket) => {
        const key = groupOption.keyOf(ticket);
        const bucket = acc.get(key) ?? [];
        bucket.push(ticket);
        acc.set(key, bucket);
        return acc;
      }, new Map())
    : null;

  // Mesmo contrato de abrir o ticket para a linha da tabela e para o cartão.
  const openProps = (ticket: Ticket) => ({
    'data-ticket-result': '',
    tabIndex: 0,
    'aria-keyshortcuts': 'Enter',
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      // Só o próprio item: Enter no link do número já abre pelo link.
      if (event.key !== 'Enter' || event.target !== event.currentTarget) return;
      event.preventDefault();
      openInTab(ticketPath(ticket), ticketTabTitle(ticket));
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      // The number link and any button handle their own click.
      if ((event.target as HTMLElement).closest('a, button')) return;
      openInTab(ticketPath(ticket), ticketTabTitle(ticket));
    },
  });

  const allExpanded = groups
    ? Array.from(groups.keys()).every((key) => !collapsedGroups.has(key))
    : true;
  const toggleAllGroups = () =>
    setCollapsedGroups(
      allExpanded && groups ? new Set(groups.keys()) : new Set(),
    );

  const renderGroupHeader = (
    groupKey: string,
    count: number,
    isExpanded: boolean,
  ) => (
    <button
      type="button"
      data-ticket-group=""
      aria-expanded={isExpanded}
      onClick={() => toggleGroup(groupKey)}
      className="flex w-full cursor-pointer items-center gap-2 rounded-control text-left text-[13px] font-semibold text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      {isExpanded ? (
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-gray-500"
        />
      ) : (
        <ChevronRight
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-gray-500"
        />
      )}
      <span>
        {groupKey} ({count})
      </span>
    </button>
  );

  return (
    <div className="relative space-y-2 [&>button:first-child]:mb-0">
      {tickets.length > 0 && (
        <button
          type="button"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-brand-800 focus:ring-2 focus:ring-brand-600"
          onClick={(event) => {
            const list = event.currentTarget.parentElement;
            const firstResult = list?.querySelector<HTMLElement>(
              '[data-ticket-result]',
            );
            const firstGroup = list?.querySelector<HTMLElement>(
              'button[data-ticket-group]',
            );
            (firstResult ?? firstGroup)?.focus();
          }}
        >
          Ir para os resultados
        </button>
      )}
      <TicketListToolbar
        resetColumns={preferences.resetColumns}
        config={config}
        setCollapsedGroups={setCollapsedGroups}
        setGroupBy={setGroupBy}
        isGrouped={isGrouped}
        tickets={tickets}
        toggleAllGroups={toggleAllGroups}
        allExpanded={allExpanded}
        isNarrow={isNarrow}
        columnMenuRef={columnMenuRef}
        columnButtonRef={columnButtonRef}
        isColumnMenuOpen={isColumnMenuOpen}
        setIsColumnMenuOpen={setIsColumnMenuOpen}
        columns={columns}
        visibility={visibility}
        onOrderChange={reorderVisible}
        setColumnVisibility={setColumnVisibility}
        sort={sort}
        handleSortFieldChange={handleSortFieldChange}
        sortableColumns={sortableColumns}
        handleSortDirChange={handleSortDirChange}
        totalPages={totalPages}
      />

      {tickets.length === 0 ? (
        <TicketListEmptyState
          hasFilters={hasFilters}
          onResetFilters={onResetFilters}
          openInTab={openInTab}
        />
      ) : isNarrow ? (
        <TicketListCards
          showSla={visibility.sla !== false}
          sortColumn={sortableColumns.find(
            (col) =>
              col.sortField ===
              (sort.field === 'agentId' ? 'agentName' : sort.field),
          )}
          isGrouped={isGrouped}
          groups={groups}
          collapsedGroups={collapsedGroups}
          renderGroupHeader={renderGroupHeader}
          tickets={tickets}
          openProps={openProps}
        />
      ) : (
        <TicketListTable
          visibleColumns={visibleColumns}
          columnSizing={Object.fromEntries(
            Object.entries(config.grid.columnSizing ?? {}).filter(([id]) =>
              allowed.some((col) => col.id === id),
            ),
          )}
          onColumnSizingChange={preferences.setColumnSizing}
          onColumnOrderChange={reorderVisible}
          sort={sort}
          handleSortClick={handleSortClick}
          isGrouped={isGrouped}
          groups={groups}
          collapsedGroups={collapsedGroups}
          renderGroupHeader={renderGroupHeader}
          tickets={tickets}
          openProps={openProps}
        />
      )}
    </div>
  );
}

export default TicketList;
