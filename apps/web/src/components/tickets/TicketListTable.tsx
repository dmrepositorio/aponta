import { useFrozenTicketColumns } from './useFrozenTicketColumns';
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

function headerLabelClass(id: string, manual: boolean) {
  if (manual) return 'truncate';
  // Reserva duas linhas para os vencimentos sem isolar a preposição "de".
  if (id === 'responseDeadline' || id === 'resolveDeadline') return 'w-16';
  return id === 'serviceDesk' ? 'w-14' : 'max-w-28';
}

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
  const { header, frozenStyle, revealFocus } =
    useFrozenTicketColumns(columnIds);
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
      className="bg-surface cursor-pointer border-b border-gray-200 last:border-0 hover:bg-grid-row-hover focus-within:bg-grid-row-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500"
    >
      {visibleColumns.map((col, index) => (
        <td
          key={col.id}
          style={{
            ...frozenStyle(index),
            minWidth:
              !manual && col.id === 'sla' && ticket.indicators?.internal
                ? '18rem'
                : undefined,
          }}
          className="px-2 py-2 align-middle text-[13px] leading-5 text-gray-700 [&_[data-ticket-tag]]:border-transparent [&_[data-ticket-tag]]:bg-transparent [&_[data-ticket-tag]]:px-0"
        >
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
        <tr
          ref={header}
          onFocusCapture={revealFocus}
          className="border-b border-gray-200 bg-gray-80"
        >
          {visibleColumns.map((col, index) => (
            <th
              key={col.id}
              {...columnDragProps(col.id)}
              style={{
                ...frozenStyle(index),
                width: manual ? (widths[col.id] ?? 150) : undefined,
              }}
              aria-label={col.label}
              aria-sort={
                col.sortField && col.sortField === sort.field
                  ? sort.dir === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined
              }
              className={`isolate min-w-[48px] px-2 text-left align-middle text-[12px] font-medium leading-4 text-gray-700 [&_[role=separator]]:opacity-50 hover:[&_[role=separator]]:opacity-100 focus-within:[&_[role=separator]]:opacity-100 [&_[data-resizing]]:border-brand-600 ${columnDragClass}`}
            >
              <div
                className={
                  manual && widths[col.id] < 80
                    ? 'flex min-h-11 flex-col items-start justify-center'
                    : 'flex min-h-11 items-center justify-between gap-1'
                }
              >
                {col.sortField ? (
                  <button
                    type="button"
                    onClick={() => handleSortClick(col.sortField as string)}
                    title={
                      col.label +
                      ' · ' +
                      (col.sortField === sort.field && sort.dir === 'asc'
                        ? 'Ordenar em ordem decrescente'
                        : 'Ordenar em ordem crescente')
                    }
                    className="inline-flex min-h-7 min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-control text-left hover:underline focus-visible:underline decoration-dotted decoration-gray-400 underline-offset-4 outline-none hover:text-brand-700 hover:decoration-solid focus-visible:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    <span className={headerLabelClass(col.id, manual)}>
                      {col.label}
                    </span>
                    {col.sortField === sort.field &&
                      (sort.dir === 'asc' ? (
                        <ArrowUp
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-brand-700"
                        />
                      ) : (
                        <ArrowDown
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-brand-700"
                        />
                      ))}
                  </button>
                ) : (
                  col.label
                )}
                <TicketColumnFilterButton id={col.id} label={col.label} />
              </div>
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
