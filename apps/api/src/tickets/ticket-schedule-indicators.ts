import { Prisma, Ticket } from '@prisma/client';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  canReadIndicator,
  TicketOperationContext,
} from './ticket-operation-context';

export type ScheduleState = 'CURRENT' | 'UPCOMING' | 'ENDED' | 'NONE';

async function visibleAgents(
  ctx: TicketOperationContext,
  active: Ticket[],
  user: CurrentUserPayload,
) {
  const pairs = active.flatMap((ticket) =>
    ticket.agentId ? [{ ticketId: ticket.id, userId: ticket.agentId }] : [],
  );
  if (
    !pairs.length ||
    !ctx.scope ||
    !ctx.agendaAccess ||
    !(await canReadIndicator(ctx, user, 'VIEW_ALL_SCHEDULES'))
  )
    return [];
  const where = await ctx.scope.appointmentWhere(user);
  if (!Object.keys(where).length) return pairs;
  // Com visão parcial de uma organização não se pode concluir que o responsável está sem agenda.
  if (Object.keys(where).length !== 1 || where.userId !== user.id) return [];
  // Mesma autorização de AgendaService.findAll ao consultar um userId específico.
  if (await ctx.agendaAccess.canViewOtherUsers(user)) return pairs;
  return pairs.filter((pair) => pair.userId === user.id);
}

export async function scheduleIndicators(
  ctx: TicketOperationContext,
  active: Ticket[],
  user: CurrentUserPayload,
  scope: Prisma.TicketWhereInput,
  now: Date,
) {
  const states = new Map<string, { schedule: ScheduleState | null }>();
  try {
    const pairs = await visibleAgents(ctx, active, user);
    if (!pairs.length) return states;
    const agents = new Map(pairs.map((pair) => [pair.ticketId, pair.userId]));
    for (const id of agents.keys()) states.set(id, { schedule: null });
    const visits = await ctx.prisma.appointment.findMany({
      where: { type: 'AGENDA', ticket: { is: scope }, OR: pairs },
      select: { ticketId: true, userId: true, startTime: true, endTime: true },
    });
    for (const id of agents.keys()) states.set(id, { schedule: 'NONE' });
    for (const { ticketId, userId, startTime, endTime } of visits) {
      if (!ticketId || agents.get(ticketId) !== userId) continue;
      const previous = states.get(ticketId)?.schedule;
      if (previous === 'CURRENT') continue;
      if (startTime <= now && now < endTime)
        states.set(ticketId, { schedule: 'CURRENT' });
      else if (startTime > now) states.set(ticketId, { schedule: 'UPCOMING' });
      else if (previous === 'NONE') states.set(ticketId, { schedule: 'ENDED' });
    }
  } catch {
    ctx.logger.log(
      'Situação da agenda indisponível para a página de chamados.',
    );
  }
  return states;
}
