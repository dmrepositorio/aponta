// Cartões da lista de chamados (abaixo de 640 px), agrupados ou não. Só recebe props: os grupos
// recolhidos e o contrato de abrir o chamado ficam na TicketList, que os usa também na tabela
// (issue 649, divisão da TicketList sem mudar comportamento).
import type { Ticket } from '../../hooks/useTickets';
import { TicketStatusTag } from './TicketTags';
import { TicketNumberLink, TicketSlaCell } from './TicketListCells';
import type {
  TicketListGroupHeaderRenderer,
  TicketListOpenProps,
} from './ticketListTypes';

export function TicketListCards({
  isGrouped,
  groups,
  collapsedGroups,
  renderGroupHeader,
  tickets,
  openProps,
}: {
  isGrouped: boolean;
  groups: Map<string, Ticket[]> | null;
  collapsedGroups: Set<string>;
  renderGroupHeader: TicketListGroupHeaderRenderer;
  tickets: Ticket[];
  openProps: TicketListOpenProps;
}) {
  // Cartão (< 640 px): número, status, título e SLA. Os dados vêm do mesmo modelo da linha.
  const renderCard = (ticket: Ticket) => (
    <li
      key={ticket.id}
      {...openProps(ticket)}
      className="cursor-pointer space-y-2 rounded-control border border-gray-200 bg-surface p-3 hover:bg-grid-row-hover focus-within:bg-grid-row-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500"
    >
      <div className="flex items-center justify-between gap-2">
        <TicketNumberLink ticket={ticket} />
        <TicketStatusTag status={ticket.status} />
      </div>
      <p className="break-words text-[14px] font-medium text-gray-900">
        {ticket.title}
      </p>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-gray-600">
        <span>SLA</span>
        <TicketSlaCell ticket={ticket} />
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
                <ul aria-label={groupKey} className="space-y-2">
                  {groupTickets.map(renderCard)}
                </ul>
              )}
            </div>
          );
        })
      ) : (
        <ul aria-label="Chamados" className="space-y-2">
          {tickets.map(renderCard)}
        </ul>
      )}
    </div>
  );
}
