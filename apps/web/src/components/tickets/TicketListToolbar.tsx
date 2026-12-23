// Barra da lista de chamados: "Agrupar por", recolher/expandir grupos, menu de colunas e, no celular,
// a ordenação. Só recebe props: a preferência da tela, a ordenação, os grupos recolhidos e o menu
// ficam na TicketList, que também os usa na tabela e nos cartões (issue 649, sem mudar comportamento).
import { useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { Ticket } from '../../hooks/useTickets';
import type {
  UserScreenConfig,
  useUserScreenConfig,
} from '../../hooks/useUserScreenConfig';
import { EzSelect } from '../ds';
import { GROUP_OPTIONS, type ColumnDef } from './ticketListColumns';
import { TicketMobileColumnFilters } from './TicketColumnFilters';
import { TicketListColumnMenu } from './TicketListColumnMenu';
import type { TicketListSort } from './ticketListTypes';

type ScreenConfigHook = ReturnType<typeof useUserScreenConfig>;

export function TicketListToolbar({
  resetColumns,
  config,
  setCollapsedGroups,
  setGroupBy,
  isGrouped,
  tickets,
  toggleAllGroups,
  allExpanded,
  isNarrow,
  columnMenuRef,
  columnButtonRef,
  isColumnMenuOpen,
  setIsColumnMenuOpen,
  columns,
  setColumnVisibility,
  sort,
  handleSortFieldChange,
  sortableColumns,
  handleSortDirChange,
  totalPages,
}: {
  resetColumns: ScreenConfigHook['resetColumns'];
  config: UserScreenConfig;
  setCollapsedGroups: Dispatch<SetStateAction<Set<string>>>;
  setGroupBy: ScreenConfigHook['setGroupBy'];
  isGrouped: boolean;
  tickets: Ticket[];
  toggleAllGroups: () => void;
  allExpanded: boolean;
  isNarrow: boolean;
  columnMenuRef: RefObject<HTMLDivElement | null>;
  columnButtonRef: RefObject<HTMLButtonElement | null>;
  isColumnMenuOpen: boolean;
  setIsColumnMenuOpen: Dispatch<SetStateAction<boolean>>;
  columns: ColumnDef[];
  setColumnVisibility: ScreenConfigHook['setColumnVisibility'];
  sort: TicketListSort;
  handleSortFieldChange: (field: string) => void;
  sortableColumns: ColumnDef[];
  handleSortDirChange: (dir: 'asc' | 'desc') => void;
  totalPages?: number;
}) {
  const [reset, setReset] = useState<{
    before: UserScreenConfig['grid'];
    after: UserScreenConfig['grid'];
  }>();
  // Uma nova edição ou a troca de usuário substitui a grade. Nunca desfazer sobre ela.
  const canUndo = reset?.after === config.grid;
  function toggleReset() {
    if (reset && canUndo) {
      resetColumns(reset.before);
      setReset(undefined);
    } else {
      setReset({ before: config.grid, after: resetColumns() });
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center gap-2">
        <label
          htmlFor="ticket-list-group-by"
          className="text-[13px] font-medium text-gray-700"
        >
          Agrupar por
        </label>
        <EzSelect
          id="ticket-list-group-by"
          aria-label="Agrupar por"
          variant="compact"
          className="w-auto"
          value={config.groupBy || 'none'}
          onChange={(e) => {
            // Ao escolher o agrupamento, todos os grupos começam expandidos.
            setCollapsedGroups(new Set());
            setGroupBy(e.target.value);
          }}
        >
          {GROUP_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </EzSelect>
      </div>

      {isGrouped && tickets.length > 0 && (
        <button
          type="button"
          onClick={toggleAllGroups}
          className="max-sm:h-11 sm:h-[var(--control-height-compact)] rounded-control border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-700 hover:bg-gray-90"
        >
          {allExpanded ? 'Recolher tudo' : 'Expandir tudo'}
        </button>
      )}

      {/* Nos cartões as colunas não existem: o menu de colunas não teria efeito. */}
      {!isNarrow && (
        <div className="ml-auto flex items-center gap-1">
          <TicketListColumnMenu
            columnMenuRef={columnMenuRef}
            columnButtonRef={columnButtonRef}
            isColumnMenuOpen={isColumnMenuOpen}
            setIsColumnMenuOpen={setIsColumnMenuOpen}
            columns={columns}
            config={config}
            setColumnVisibility={setColumnVisibility}
          />
          <button
            type="button"
            className="ez-touch-target inline-flex h-[var(--control-height-compact)] items-center gap-1.5 rounded-control px-2 text-[13px] font-medium text-gray-600 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-brand-500"
            title={
              canUndo
                ? 'Desfazer restauração das colunas'
                : 'Restaurar ordem, larguras e visibilidade das colunas'
            }
            onClick={toggleReset}
          >
            {canUndo ? (
              <>
                <Undo2 aria-hidden="true" className="size-3.5" /> Desfazer
                restauração
              </>
            ) : (
              <>
                <RotateCcw aria-hidden="true" className="size-3.5" /> Restaurar
                colunas
              </>
            )}
          </button>
        </div>
      )}

      {isNarrow && <TicketMobileColumnFilters />}
      {/* Sem cabeçalho de coluna nos cartões, a ordenação vem destes dois campos. */}
      {isNarrow && tickets.length > 0 && (
        <>
          <EzSelect
            aria-label="Ordenar por"
            variant="compact"
            className="w-auto"
            value={sort.field ?? ''}
            onChange={(e) => handleSortFieldChange(e.target.value)}
          >
            <option value="" disabled>
              Ordenar por
            </option>
            {sortableColumns.map((col) => (
              <option key={col.id} value={col.sortField}>
                {col.label}
              </option>
            ))}
          </EzSelect>
          <EzSelect
            aria-label="Direção da ordenação"
            variant="compact"
            className="w-auto"
            value={sort.dir}
            disabled={!sort.field}
            onChange={(e) =>
              handleSortDirChange(e.target.value as 'asc' | 'desc')
            }
          >
            <option value="asc">Crescente</option>
            <option value="desc">Decrescente</option>
          </EzSelect>
        </>
      )}

      {isGrouped && tickets.length > 0 && totalPages && totalPages > 1 && (
        <span className="text-[12px] text-gray-500">
          Agrupando os {tickets.length} chamados desta página.
        </span>
      )}
    </div>
  );
}
