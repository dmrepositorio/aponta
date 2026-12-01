// Tabela da lista de chamados (640 px ou mais): cabeçalho com ordenação e linhas, agrupadas ou não.
// Só recebe props: a ordenação, os grupos recolhidos e o contrato de abrir o chamado ficam na
// TicketList (issue 649, divisão da TicketList sem mudar comportamento).
import { Fragment } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { Ticket } from '../../hooks/useTickets';
import type { ColumnDef } from './ticketListColumns';
import type {
  TicketListGroupHeaderRenderer,
  TicketListOpenProps,
  TicketListSort,
} from './ticketListTypes';

export function TicketListTable({
  visibleColumns,
  sort,
  handleSortClick,
  isGrouped,
  groups,
  collapsedGroups,
  renderGroupHeader,
  tickets,
  openProps,
}: {
  visibleColumns: ColumnDef[];
  sort: TicketListSort;
  handleSortClick: (field: string) => void;
  isGrouped: boolean;
  groups: Map<string, Ticket[]> | null;
  collapsedGroups: Set<string>;
  renderGroupHeader: TicketListGroupHeaderRenderer;
  tickets: Ticket[];
  openProps: TicketListOpenProps;
}) {
  const renderRow = (ticket: Ticket) => (
    <tr
      key={ticket.id}
      {...openProps(ticket)}
      className="cursor-pointer border-b border-gray-100 last:border-0 hover:bg-grid-row-hover focus-within:bg-grid-row-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500"
    >
      {visibleColumns.map((col) => (
        <td key={col.id} className="px-3 py-2 text-[13px] text-gray-700">
          {col.render(ticket)}
        </td>
      ))}
    </tr>
  );

  return (
    <div
      role="region"
      aria-label="Tabela de chamados"
      tabIndex={0}
      className="overflow-x-auto rounded-control border border-gray-200 bg-white outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      <table className="w-full min-w-[720px] text-left">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-80">
            {visibleColumns.map((col) => (
              <th
                key={col.id}
                aria-sort={
                  col.sortField && col.sortField === sort.field
                    ? sort.dir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className="px-3 py-2 text-[12px] font-semibold text-gray-600"
              >
                {col.sortField ? (
                  <button
                    type="button"
                    onClick={() => handleSortClick(col.sortField as string)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-control outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    {col.label}
                    {col.sortField === sort.field &&
                      (sort.dir === 'asc' ? (
                        <ArrowUp aria-hidden="true" className="h-3 w-3" />
                      ) : (
                        <ArrowDown aria-hidden="true" className="h-3 w-3" />
                      ))}
                  </button>
                ) : (
                  col.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isGrouped
            ? Array.from(groups ?? []).map(([groupKey, groupTickets]) => {
                const isExpanded = !collapsedGroups.has(groupKey);
                return (
                  <Fragment key={groupKey}>
                    <tr className="bg-gray-80">
                      <td colSpan={visibleColumns.length} className="px-3 py-2">
                        {renderGroupHeader(
                          groupKey,
                          groupTickets.length,
                          isExpanded,
                        )}
                      </td>
                    </tr>
                    {isExpanded && groupTickets.map(renderRow)}
                  </Fragment>
                );
              })
            : tickets.map(renderRow)}
        </tbody>
      </table>
    </div>
  );
}
