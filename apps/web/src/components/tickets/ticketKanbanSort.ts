// Ordenação dos cards dentro de cada coluna (D6b) (issue 668).
import type { Ticket } from '../../hooks/useTickets';
import { statusColumns } from './ticketKanbanCommon';

const PRIORITY_RANK: Record<string, number> = {
  LOW: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
};
const STATUS_RANK: Record<string, number> = Object.fromEntries(
  statusColumns.map((status, index) => [status, index]),
);

function sortValue(ticket: Ticket, field: string): string | number {
  switch (field) {
    case 'title':
      return ticket.title.toLowerCase();
    case 'protocol':
      return ticket.protocol.toLowerCase();
    case 'agent':
      return (ticket.agent?.name ?? '').toLowerCase();
    case 'priority':
      return PRIORITY_RANK[ticket.priority] ?? 0;
    case 'status':
      return STATUS_RANK[ticket.status] ?? 0;
    case 'resolveDeadline':
      return ticket.resolveDeadline
        ? new Date(ticket.resolveDeadline).getTime()
        : 0;
    case 'responseDeadline':
      return ticket.responseDeadline
        ? new Date(ticket.responseDeadline).getTime()
        : 0;
    case 'createdAt':
      return new Date(ticket.createdAt).getTime();
    case 'updatedAt':
      return new Date(ticket.updatedAt).getTime();
    default:
      return 0;
  }
}

/** Reorders cards within a column (D6b) — purely cosmetic, never re-fetches. */
export function applySort(
  list: Ticket[],
  field: string | null,
  dir: 'asc' | 'desc',
): Ticket[] {
  if (!field) return list;
  const sorted = [...list].sort((a, b) => {
    const va = sortValue(a, field);
    const vb = sortValue(b, field);
    if (va < vb) return -1;
    if (va > vb) return 1;
    return 0;
  });
  return dir === 'desc' ? sorted.reverse() : sorted;
}
