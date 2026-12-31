import { hasAttendanceManagerProfile } from '../permission-groups/attendance-manager-profile';
import {
  ScheduleState,
  scheduleIndicators,
} from './ticket-schedule-indicators';
import { TicketOperationContext } from './ticket-operation-context';
import {
  TechnicalIndicators,
  technicalIndicators,
} from './ticket-technical-indicators';
import { Prisma, Role, Ticket, TicketStatus } from '@prisma/client';
import { slaClock, slaPauseMs } from '../scheduling/sla-status';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketQueryDto } from './dto/ticket-query.dto';

export interface TicketIndicators {
  effectiveResolveDeadline: string | null;
  internal?: Partial<TechnicalIndicators> & {
    nextStep?: string;
    schedule?: ScheduleState | null;
    asOf: string;
    effectiveResponseDeadline: string | null;
    slaPercent: number | null;
    remainingMinutes: number | null;
  };
}

function effectiveDeadline(deadline: Date | null, pauseMs: number) {
  return deadline ? new Date(deadline.getTime() + pauseMs).toISOString() : null;
}

function internalSla(ticket: Ticket, now: Date, pauseMs: number) {
  const clock = ticket.resolveDeadline
    ? slaClock(ticket.createdAt, ticket.resolveDeadline, now, pauseMs)
    : null;
  const minutes = clock ? clock.remainingMs / 60_000 : null;
  return {
    asOf: now.toISOString(),
    effectiveResponseDeadline: effectiveDeadline(
      ticket.responseDeadline,
      pauseMs,
    ),
    slaPercent:
      clock && clock.intervalMs > 0
        ? Math.max(0, Math.min(100, Math.floor(100 * clock.fraction)))
        : null,
    remainingMinutes:
      minutes === null
        ? null
        : Math.sign(minutes) * Math.ceil(Math.abs(minutes)),
  };
}

// A opção da consulta não amplia o escopo de solicitante ou de organização.
function isTeamScope(user: CurrentUserPayload, scope: Prisma.TicketWhereInput) {
  const team =
    user.role === Role.ADMIN ||
    user.role === Role.AGENT ||
    user.role === Role.AGENT_MASTER;
  return (
    team && (Object.keys(scope).length === 0 || Boolean(scope.serviceDesk))
  );
}

// O cálculo recebe apenas a página já filtrada pelo escopo e pela paginação.
export async function pageIndicators(
  ctx: TicketOperationContext,
  tickets: Ticket[],
  query: TicketQueryDto,
  currentUser: CurrentUserPayload,
  scope: Prisma.TicketWhereInput,
  now: Date,
) {
  if (query.includeIndicators !== 'true') return tickets;
  const team = isTeamScope(currentUser, scope);
  const active = team ? tickets.filter(isActive) : [];
  const [technical, schedules, suggest] = await Promise.all([
    technicalIndicators(ctx, active, currentUser, scope),
    scheduleIndicators(ctx, active, currentUser, scope, now),
    active.length && ctx.flags
      ? hasAttendanceManagerProfile(ctx.flags, ctx.prisma, currentUser).catch(
          () => false,
        )
      : false,
  ]);
  return tickets.map((ticket) => {
    const pauseMs = slaPauseMs(
      now,
      ticket.slaAccumulatedPauseTime,
      ticket.slaPausedAt,
    );
    const indicators: TicketIndicators = {
      effectiveResolveDeadline: effectiveDeadline(
        ticket.resolveDeadline,
        pauseMs,
      ),
    };
    if (team && isActive(ticket)) {
      indicators.internal = {
        ...internalSla(ticket, now, pauseMs),
        ...technical.get(ticket.id),
        ...schedules.get(ticket.id),
      };
      if (suggest)
        indicators.internal.nextStep = nextStep(ticket, indicators.internal);
    }
    return { ...ticket, indicators };
  });
}

function isActive(ticket: Ticket) {
  return (
    ticket.status !== TicketStatus.RESOLVED &&
    ticket.status !== TicketStatus.CLOSED
  );
}

// A primeira condição comprovada prevalece. Omissão e falha não significam ausência.
function nextStep(
  ticket: Ticket,
  summary: NonNullable<TicketIndicators['internal']>,
) {
  if (!ticket.agentId) return 'Atribuir responsável';
  if (ticket.status === TicketStatus.PENDING_APPROVAL)
    return 'Analisar aprovação';
  if (ticket.status === TicketStatus.PENDING_CUSTOMER)
    return 'Acompanhar resposta';
  const { effort, schedule, remainingMinutes } = summary;
  if (effort?.minutes && effort.consumedMinutes >= effort.minutes)
    return 'Revisar estimativa';
  if (remainingMinutes !== null && remainingMinutes <= 0)
    return 'Alinhar novo prazo';
  if (effort?.minutes === null) return 'Solicitar estimativa';
  if (schedule === 'NONE' || schedule === 'ENDED') return 'Agendar atendimento';
  return 'Acompanhar execução';
}
