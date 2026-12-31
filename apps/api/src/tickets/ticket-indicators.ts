import { Ticket } from '@prisma/client';
import { slaPauseMs } from '../scheduling/sla-status';
import { TicketQueryDto } from './dto/ticket-query.dto';

export interface TicketIndicators {
  effectiveResolveDeadline: string | null;
}

// O cálculo recebe apenas a página já filtrada pelo escopo e pela paginação.
export function pageIndicators<T extends Ticket>(
  tickets: T[],
  query: TicketQueryDto,
) {
  if (query.includeIndicators !== 'true') return tickets;
  const now = new Date();
  return tickets.map((ticket) => {
    const pauseMs = slaPauseMs(
      now,
      ticket.slaAccumulatedPauseTime,
      ticket.slaPausedAt,
    );
    const indicators: TicketIndicators = {
      effectiveResolveDeadline: ticket.resolveDeadline
        ? new Date(ticket.resolveDeadline.getTime() + pauseMs).toISOString()
        : null,
    };
    return { ...ticket, indicators };
  });
}
