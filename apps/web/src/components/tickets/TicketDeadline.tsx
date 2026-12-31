import type { Ticket } from '../../hooks/useTickets';
import { formatDateTime } from '../../lib/formatDateTime';

export function TicketDeadline({ ticket }: { ticket: Ticket }) {
  const deadline = ticket.indicators?.effectiveResolveDeadline;
  if (!deadline) {
    return ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? null : (
      <span>Prazo a definir</span>
    );
  }
  return (
    <span className="text-xs font-medium tabular-nums text-gray-700">
      Prazo · <time dateTime={deadline}>{formatDateTime(deadline)}</time>
    </span>
  );
}
