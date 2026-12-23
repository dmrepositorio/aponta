// Tabela da lista de chamados (640 px ou mais): cabeçalho com ordenação e linhas, agrupadas ou não.
// Só recebe props: a ordenação, os grupos recolhidos e o contrato de abrir o chamado ficam na
// TicketList (issue 649, divisão da TicketList sem mudar comportamento).
import { EzColumnResizeHandle } from '../ds/EzColumnResizeHandle';
import { TicketColumnFilterButton } from './TicketColumnFilters';
import { Fragment, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { Ticket } from '../../hooks/useTickets';
import { columnDragClass, useGridColumnDrag } from '../ds/useGridColumnDrag';
import { EzGridWrapper } from '../ds';
import type { ColumnDef } from './ticketListColumns';
import type {
  TicketListGroupHeaderRenderer,
  TicketListOpenProps,
  TicketListSort,
} from './ticketListTypes';

export function TicketListTable({
  visibleColumns,
  columnSizing,
  onColumnSizingChange,
  onColumnOrderChange,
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
  columnSizing: Record<string, number>;
  onColumnSizingChange: (widths: Record<string, number>) => void;
  onColumnOrderChange: (ids: string[]) => void;
  sort: TicketListSort;
  handleSortClick: (field: string) => void;
  isGrouped: boolean;
  groups: Map<string, Ticket[]> | null;
  collapsedGroups: Set<string>;
  renderGroupHeader: TicketListGroupHeaderRenderer;
  tickets: Ticket[];
  openProps: TicketListOpenProps;
}) {
  const [preview, setPreview] = useState<Record<string, number>>();
  const widths = preview ?? columnSizing;
  const manual = Object.keys(widths).length > 0;
  const columnIds = visibleColumns.map((col) => col.id);
  function commitWidths(next: Record<string, number>) {
    setPreview(undefined);
    onColumnSizingChange(
      Object.fromEntries(
        Object.entries(next).map(([id, size]) => [
          id,
          Math.min(2048, Math.max(48, size)),
        ]),
      ),
    );
  }
  const columnDragProps = useGridColumnDrag(
    () => columnIds,
    onColumnOrderChange,
  );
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
    // A lista mantém os 720 px de largura mínima: o `sm:` repete o valor porque o
    // wrapper usa 600 px a partir de 640 px (issue 706). O raio vai como valor, e
    // não como rounded-control, que o tailwind-merge não reconhece (issue 704).
    <EzGridWrapper
      tableLabel="Chamados"
      className="rounded-[var(--radius-control)]"
      tableClassName={
        manual
          ? 'table-fixed w-px sm:min-w-0 [&_td]:overflow-hidden [&_td]:[overflow-wrap:anywhere] [&_td_span]:min-w-0 [&_th]:[overflow-wrap:anywhere]'
          : 'min-w-[720px] sm:min-w-[720px]'
      }
    >
      <thead>
        <tr className="border-b border-gray-200 bg-gray-80">
          {visibleColumns.map((col) => (
            <th
              key={col.id}
              {...columnDragProps(col.id)}
              style={manual ? { width: widths[col.id] ?? 150 } : undefined}
              aria-label={col.label}
              aria-sort={
                col.sortField && col.sortField === sort.field
                  ? sort.dir === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined
              }
              className={`min-w-[48px] px-3 py-2 text-[12px] font-semibold text-gray-600 ${columnDragClass}`}
            >
              {col.sortField ? (
                <button
                  type="button"
                  onClick={() => handleSortClick(col.sortField as string)}
                  title={
                    col.sortField === sort.field && sort.dir === 'asc'
                      ? 'Ordenar em ordem decrescente'
                      : 'Ordenar em ordem crescente'
                  }
                  className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-control outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {col.label}
                  {col.sortField !== sort.field && (
                    <span
                      aria-hidden="true"
                      className="text-gray-600 after:content-['↕']"
                    />
                  )}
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
              <TicketColumnFilterButton id={col.id} label={col.label} />
              <EzColumnResizeHandle
                id={col.id}
                columnIds={columnIds}
                sizing={widths}
                minSize={48}
                maxSize={2048}
                onResize={setPreview}
                onCommit={commitWidths}
              />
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
    </EzGridWrapper>
  );
}
