import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Ticket, TicketPriority, TicketStatus } from '@prisma/client';
import { addBusinessHours } from '../scheduling/business-hours';
import { getSlaStatus } from '../scheduling/sla-status';
import {
  assertDeskAllowsAddSlaHours,
  assertListedAgentMayMutate,
} from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  deskActorFor,
  loadTicketDeskPolicy,
  TicketOperationContext,
} from './ticket-operation-context';

/**
 * SLA offsets in hours, per priority, as specified in the task brief.
 */
const SLA_HOURS: Record<
  TicketPriority,
  { responseHours: number; resolveHours: number }
> = {
  CRITICAL: { responseHours: 1, resolveHours: 4 },
  HIGH: { responseHours: 4, resolveHours: 8 },
  MEDIUM: { responseHours: 8, resolveHours: 24 },
  LOW: { responseHours: 24, resolveHours: 72 },
};

/**
 * Calculates SLA deadlines counting only *business* hours, as configured
 * via the service desk's Expediente (`BusinessHour` + `Holiday`). A
 * service desk with no Expediente configured (`businessHours.length ===
 * 0`) falls back to plain 24/7 wall-clock hours — see
 * `addBusinessHours` in `../scheduling/business-hours`.
 *
 * `slaOverrides` lets a specific ServiceDesk override the global
 * SLA_HOURS defaults per-priority (Tiflux-parity "Meta de SLA" per
 * client desk). Each response/resolve pair is independently nullable —
 * a desk can override just one priority and fall back to the global
 * default for the rest.
 */
export function calculateSla(
  createdAt: Date,
  priority: TicketPriority,
  businessHours: { weekday: number; startTime: string; endTime: string }[],
  holidays: { date: Date }[],
  slaOverrides?: Partial<
    Record<
      TicketPriority,
      { responseHours?: number | null; resolveHours?: number | null }
    >
  >,
): { responseDeadline: Date; resolveDeadline: Date } {
  const defaults = SLA_HOURS[priority];
  const override = slaOverrides?.[priority];
  const responseHours = override?.responseHours ?? defaults.responseHours;
  const resolveHours = override?.resolveHours ?? defaults.resolveHours;
  return {
    responseDeadline: addBusinessHours(
      createdAt,
      responseHours,
      businessHours,
      holidays,
    ),
    resolveDeadline: addBusinessHours(
      createdAt,
      resolveHours,
      businessHours,
      holidays,
    ),
  };
}

/**
 * Builds the per-priority SLA override map for `calculateSla` from a
 * ServiceDesk row's `sla*Hours` columns (Tiflux-parity "Meta de SLA"
 * configured per client desk). A desk with all fields `null` yields an
 * all-undefined map, so `calculateSla` transparently falls back to the
 * global SLA_HOURS defaults.
 */
export function buildSlaOverrides(desk: {
  slaCriticalResponseHours: number | null;
  slaCriticalResolveHours: number | null;
  slaHighResponseHours: number | null;
  slaHighResolveHours: number | null;
  slaMediumResponseHours: number | null;
  slaMediumResolveHours: number | null;
  slaLowResponseHours: number | null;
  slaLowResolveHours: number | null;
}): Partial<
  Record<
    TicketPriority,
    { responseHours?: number | null; resolveHours?: number | null }
  >
> {
  return {
    CRITICAL: {
      responseHours: desk.slaCriticalResponseHours,
      resolveHours: desk.slaCriticalResolveHours,
    },
    HIGH: {
      responseHours: desk.slaHighResponseHours,
      resolveHours: desk.slaHighResolveHours,
    },
    MEDIUM: {
      responseHours: desk.slaMediumResponseHours,
      resolveHours: desk.slaMediumResolveHours,
    },
    LOW: {
      responseHours: desk.slaLowResponseHours,
      resolveHours: desk.slaLowResolveHours,
    },
  };
}

/**
 * Adds `responseSlaStatus`/`resolveSlaStatus` ('ON_TRACK' | 'AT_RISK' |
 * 'BREACHED' | null) to a ticket payload, derived from its
 * createdAt/deadlines relative to "now". Pure presentation data — not
 * persisted — so every read path (list + detail) can decorate
 * consistently without duplicating the classification logic.
 */
export function decorateWithSlaStatus<
  T extends {
    status: TicketStatus;
    createdAt: Date;
    responseDeadline: Date | null;
    resolveDeadline: Date | null;
    slaAccumulatedPauseTime: number;
    slaPausedAt: Date | null;
  },
>(
  ticket: T,
): T & { responseSlaStatus: string | null; resolveSlaStatus: string | null } {
  // Once a ticket reaches a terminal state, elapsed wall-clock time no
  // longer reflects whether the SLA was honored (we don't track a
  // resolvedAt/closedAt timestamp to compare against). Showing a
  // permanently "BREACHED" badge on a ticket resolved on time would be
  // misleading, so SLA status is only meaningful while the ticket is open.
  const isTerminal =
    ticket.status === TicketStatus.RESOLVED ||
    ticket.status === TicketStatus.CLOSED;
  if (isTerminal) {
    return {
      ...ticket,
      responseSlaStatus: null,
      resolveSlaStatus: null,
    };
  }

  const now = new Date();
  return {
    ...ticket,
    responseSlaStatus: getSlaStatus(
      ticket.createdAt,
      ticket.responseDeadline,
      now,
      ticket.slaAccumulatedPauseTime,
      ticket.slaPausedAt,
    ),
    resolveSlaStatus: getSlaStatus(
      ticket.createdAt,
      ticket.resolveDeadline,
      now,
      ticket.slaAccumulatedPauseTime,
      ticket.slaPausedAt,
    ),
  };
}

export async function addTicketSlaHours(
  ctx: TicketOperationContext,
  id: string,
  hours: number,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);

  const desk = await loadTicketDeskPolicy(ctx, existing.serviceDeskId);
  if (!desk) {
    throw new BadRequestException(
      'Invalid serviceDeskId: service desk does not exist',
    );
  }
  assertDeskAllowsAddSlaHours(desk);
  assertListedAgentMayMutate({
    desk,
    user: currentUser,
    actor: await deskActorFor(ctx, currentUser),
  });

  const [businessHours, holidays] = await Promise.all([
    ctx.prisma.businessHour.findMany({
      where: { serviceDeskId: existing.serviceDeskId },
    }),
    ctx.prisma.holiday.findMany({
      where: { serviceDeskId: existing.serviceDeskId },
    }),
  ]);

  const now = new Date();
  const responseBase = existing.responseDeadline ?? now;
  const resolveBase = existing.resolveDeadline ?? now;
  // GH-710: update e audit numa transação; sem audit o update é desfeito.
  return ctx.prisma.$transaction(async (tx) => {
    if (ctx.flags?.isEnabled('technical-estimates')) {
      // Serializa com a primeira estimativa para impedir prorrogação por rota paralela.
      await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${id} FOR UPDATE`;
      if (
        await tx.technicalEstimate.findUnique({
          where: { ticketId: id },
          select: { minutes: true },
        })
      )
        throw new ForbiddenException(
          'Use a revisão da estimativa técnica para alterar o prazo.',
        );
    }
    const ticket = await tx.ticket.update({
      where: { id },
      data: {
        responseDeadline: addBusinessHours(
          responseBase,
          hours,
          businessHours,
          holidays,
        ),
        resolveDeadline: addBusinessHours(
          resolveBase,
          hours,
          businessHours,
          holidays,
        ),
      },
    });
    await tx.ticketAudit.create({
      data: {
        action: 'SLA_HOURS_ADDED',
        prevVal: String(hours),
        newVal: String(hours),
        ticketId: id,
        userId: currentUser.id,
      },
    });
    return ticket;
  });
}
