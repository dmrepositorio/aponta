// Células da lista de chamados: o link do número, o SLA e as datas, mais o caminho e o título da aba
// que a linha e o cartão também usam (issue 649, divisão da TicketList sem mudar comportamento).
import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TicketIndicators } from './TicketIndicators';
import type { Ticket } from '../../hooks/useTickets';
import { EzSlaChip, EzTag } from '../ds';
import { effectiveDeadline } from './TicketKanbanCard';
import { useOpenInTab } from '../../contexts/TabsContext';
import { formatDateTime } from '../../lib/formatDateTime';

export const ticketPath = (ticket: Ticket) => `/tickets/${ticket.id}`;
export const ticketTabTitle = (ticket: Ticket) =>
  `#${ticket.protocol} - ${ticket.title}`;

/** Same click contract as the Kanban card: modifiers and middle click stay with the browser (new tab). */
export function TicketNumberLink({ ticket }: { ticket: Ticket }) {
  const openInTab = useOpenInTab();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0)
      return;
    event.preventDefault();
    openInTab(ticketPath(ticket), ticketTabTitle(ticket));
  };
  return (
    <Link
      to={ticketPath(ticket)}
      onClick={handleClick}
      className="max-w-full rounded-control font-mono text-[12px] font-medium tabular-nums [overflow-wrap:anywhere] sm:whitespace-nowrap text-brand-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      {ticket.protocol}
    </Link>
  );
}

/** Selos de prazo da linha (mesmos do Kanban) e "Pausado" quando o relógio do SLA está parado. */
export function TicketSlaCell({
  ticket,
  detailed = false,
}: {
  ticket: Ticket;
  detailed?: boolean;
}) {
  if (ticket.indicators)
    return <TicketIndicators compact={!detailed} ticket={ticket} />;
  const now = new Date();
  const hasChips = Boolean(ticket.responseSlaStatus || ticket.resolveSlaStatus);
  if (!hasChips && !ticket.slaPausedAt)
    return <span className="text-gray-400">—</span>;
  return (
    <div className="flex flex-col items-start gap-1 tabular-nums sm:whitespace-nowrap">
      {ticket.slaPausedAt && (
        <EzTag label="Pausado" variant="gray" className="whitespace-nowrap" />
      )}
      <EzSlaChip
        kind="response"
        status={ticket.responseSlaStatus}
        deadline={effectiveDeadline(ticket.responseDeadline, ticket, now)}
        now={now}
        paused={Boolean(ticket.slaPausedAt)}
        variant={detailed ? 'detailed' : 'list'}
      />
      <EzSlaChip
        kind="resolve"
        status={ticket.resolveSlaStatus}
        deadline={effectiveDeadline(ticket.resolveDeadline, ticket, now)}
        now={now}
        paused={Boolean(ticket.slaPausedAt)}
        variant={detailed ? 'detailed' : 'list'}
      />
    </div>
  );
}

export function renderDateTime(value: string | null | undefined): ReactNode {
  if (!value) return <span className="text-gray-400">—</span>;
  return (
    <time
      dateTime={value}
      className="inline-block w-min whitespace-normal text-[12px] leading-[18px] tabular-nums text-gray-600 first-line:text-[13px] first-line:text-gray-700"
    >
      {formatDateTime(value)}
    </time>
  );
}
