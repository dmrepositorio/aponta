// Cartões da lista de chamados (abaixo de 640 px), agrupados ou não. Só recebe props: os grupos
// recolhidos e o contrato de abrir o chamado ficam na TicketList, que os usa também na tabela
// (issue 649, divisão da TicketList sem mudar comportamento).
import type { ColumnDef } from './ticketListColumns';
import type { Ticket } from '../../hooks/useTickets';
import { TicketPriorityTag, TicketStatusTag } from './TicketTags';
import { TicketNumberLink, TicketSlaCell } from './TicketListCells';
import type {
  TicketListGroupHeaderRenderer,
  TicketListOpenProps,
} from './ticketListTypes';

export function TicketListCards({
  showSla = true,
  sortColumn,
  isGrouped,
  groups,
  collapsedGroups,
  renderGroupHeader,
  tickets,
  openProps,
}: {
  showSla?: boolean;
  sortColumn?: ColumnDef;
  isGrouped: boolean;
  groups: Map<string, Ticket[]> | null;
  collapsedGroups: Set<string>;
  renderGroupHeader: TicketListGroupHeaderRenderer;
  tickets: Ticket[];
  openProps: TicketListOpenProps;
}) {
  const extraColumn =
    sortColumn &&
    !['number', 'title', 'client', 'priority', 'status'].includes(sortColumn.id)
      ? sortColumn
      : undefined;
  const cardListClass =
    'divide-y divide-gray-200 overflow-hidden rounded-control border border-gray-200 bg-surface';
  // Cartão (< 640 px): número, status, cliente, prioridade, título e SLA. Os dados vêm do mesmo modelo da linha.
  const renderCard = (ticket: Ticket) => (
    <li
      key={ticket.id}
      {...openProps(ticket)}
      className="flex min-w-0 cursor-pointer flex-col gap-1 p-2.5 [overflow-wrap:anywhere] hover:bg-grid-row-hover focus-within:bg-grid-row-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TicketNumberLink ticket={ticket} />
        <TicketStatusTag status={ticket.status} />
      </div>
      <p className="text-[15px] font-semibold leading-snug text-gray-900">
        {ticket.title}
      </p>
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-gray-700">
        <TicketPriorityTag priority={ticket.priority} />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {ticket.requester?.organization?.name || 'Sem cliente informado'}
        </span>
      </div>
      {extraColumn && (
        <div className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-gray-700 [overflow-wrap:anywhere] [&_time]:w-auto [&_time]:whitespace-nowrap">
          <span className="font-medium">{extraColumn.label}</span>
          {extraColumn.render(ticket)}
        </div>
      )}
      <div className="text-[12px] text-gray-600">
        {showSla && <TicketSlaCell ticket={ticket} detailed />}
      </div>
    </li>
  );

  return (
    <div className="space-y-2">
      {isGrouped ? (
        Array.from(groups ?? []).map(([groupKey, groupTickets]) => {
          const isExpanded = !collapsedGroups.has(groupKey);
          return (
            <div key={groupKey} className="space-y-2">
              <div className="rounded-control bg-gray-80 px-3 py-2">
                {renderGroupHeader(groupKey, groupTickets.length, isExpanded)}
              </div>
              {isExpanded && (
                <ul aria-label={groupKey} className={cardListClass}>
                  {groupTickets.map(renderCard)}
                </ul>
              )}
            </div>
          );
        })
      ) : (
        <ul aria-label="Chamados" className={cardListClass}>
          {tickets.map(renderCard)}
        </ul>
      )}
    </div>
  );
}
