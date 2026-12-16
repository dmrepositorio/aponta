import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma, Ticket, TicketStatus } from '@prisma/client';
import {
  assertDeskAllowsCancel,
  assertListedAgentMayMutate,
  isTicketBilled,
  SLA_PAUSE_STATUSES,
} from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { CLOSED_STATUSES } from './ticket-list-query';
import {
  deskActorFor,
  loadTicketDeskPolicy,
  TicketOperationContext,
} from './ticket-operation-context';
import {
  assertStatusChangeAllowed,
  isReopenTransition,
} from './ticket-status-transitions';

/**
 * Moves the ticket to a stage of its own service desk, enforcing the
 * desk-configured `TicketStageTransition` graph (or `isInitial` when the
 * ticket has no stage yet). Reaching an `isFinal` stage also closes the
 * ticket (desk's `defaultClosedStatus`, or CLOSED).
 */
export async function changeTicketStage(
  ctx: TicketOperationContext,
  id: string,
  stageId: string,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);

  const desk = await loadTicketDeskPolicy(ctx, existing.serviceDeskId);
  if (desk) {
    assertListedAgentMayMutate({
      desk,
      user: currentUser,
      actor: await deskActorFor(ctx, currentUser),
    });
  }

  const target = await ctx.prisma.ticketStage.findFirst({
    where: { id: stageId, serviceDeskId: existing.serviceDeskId },
  });
  if (!target) {
    throw new BadRequestException('Estágio não pertence à mesa do ticket');
  }

  if (existing.stageId) {
    const allowed = await ctx.prisma.ticketStageTransition.findUnique({
      where: {
        fromStageId_toStageId: {
          fromStageId: existing.stageId,
          toStageId: stageId,
        },
      },
    });
    if (!allowed) {
      throw new BadRequestException('Transição de estágio não permitida');
    }
  } else if (!target.isInitial) {
    throw new BadRequestException(
      'Ticket sem estágio só pode ir para o inicial',
    );
  }

  const updateData: Prisma.TicketUpdateInput = {
    stage: { connect: { id: stageId } },
  };
  if (target.isFinal) {
    updateData.status = desk?.defaultClosedStatus ?? TicketStatus.CLOSED;
  }

  // GH-710: update e audit numa transação; sem audit o update é desfeito.
  return ctx.prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.update({ where: { id }, data: updateData });
    await tx.ticketAudit.create({
      data: {
        ticketId: id,
        userId: currentUser.id,
        action: 'STAGE_CHANGED',
        prevVal: existing.stageId,
        newVal: stageId,
      },
    });
    return updated;
  });
}

export async function changeTicketStatus(
  ctx: TicketOperationContext,
  id: string,
  newStatus: TicketStatus,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);

  const desk = await loadTicketDeskPolicy(ctx, existing.serviceDeskId);
  const canReopen = await ctx.transitionAccess.canReopenClosed(currentUser);
  const canReleasePending =
    await ctx.transitionAccess.canReleasePendingApproval(currentUser);
  const isReopen = isReopenTransition(existing.status, newStatus) && canReopen;

  let reopenReply: string | null = null;
  let billed = false;
  if (isReopen && desk) {
    const worklogs = await ctx.prisma.worklog.findMany({
      where: { ticketId: id, voidedAt: null },
      select: { billable: true, valuationType: true, value: true },
    });
    billed = isTicketBilled(worklogs);
    const reply = billed
      ? desk.reopenDefaultReplyBilled
      : desk.reopenDefaultReplyUnbilled;
    if (reply?.trim()) {
      reopenReply = reply.trim();
    }
  }

  // Regra única (mesma do allowedStatuses do GET): mesa, papel e máquina de estados.
  assertStatusChangeAllowed({
    desk,
    user: currentUser,
    from: existing.status,
    to: newStatus,
    billed,
    canReopen,
    canReleasePending,
    deskActor: await deskActorFor(ctx, currentUser),
  });

  const updateData: Prisma.TicketUpdateInput = { status: newStatus };

  // Busca avançada "Data de Fechamento" (D8/Q1): closedAt tracks the
  // moment the ticket last entered a terminal (CLOSED_STATUSES) state,
  // and is cleared on the one allowed backward move (admin reopen) so a
  // reopened ticket doesn't keep reporting a stale closing date.
  if (CLOSED_STATUSES.includes(newStatus)) {
    updateData.closedAt = new Date();
  } else if (isReopen) {
    updateData.closedAt = null;
  }

  if (
    newStatus === TicketStatus.RESOLVED &&
    !existing.csatToken &&
    desk?.evaluationEnabled === true
  ) {
    updateData.csatToken = randomUUID();
  }

  const enteringPause =
    SLA_PAUSE_STATUSES.includes(newStatus) &&
    !SLA_PAUSE_STATUSES.includes(existing.status);
  const leavingPause =
    SLA_PAUSE_STATUSES.includes(existing.status) &&
    !SLA_PAUSE_STATUSES.includes(newStatus);
  if (enteringPause) {
    updateData.slaPausedAt = new Date();
  }
  if (leavingPause && existing.slaPausedAt) {
    const diffMinutes = Math.floor(
      (new Date().getTime() - existing.slaPausedAt.getTime()) / 60000,
    );
    updateData.slaAccumulatedPauseTime =
      existing.slaAccumulatedPauseTime + diffMinutes;
    updateData.slaPausedAt = null;
  }

  // GH-710: update, audit e comentário de reabertura numa transação; evento só sai após commit.
  const ticket = await ctx.prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.update({
      where: { id },
      data: updateData,
      include: { requester: { select: { email: true } } },
    });
    await tx.ticketAudit.create({
      data: {
        action: 'STATUS_CHANGED',
        prevVal: existing.status,
        newVal: newStatus,
        ticketId: id,
        userId: currentUser.id,
      },
    });
    if (reopenReply) {
      await tx.comment.create({
        data: {
          content: reopenReply,
          isInternal: false,
          ticketId: id,
          authorId: currentUser.id,
        },
      });
    }
    return updated;
  });

  ctx.eventEmitter.emit('ticket.status_changed', {
    ticket,
    requesterEmail: ticket.requester?.email,
  });
  return ticket;
}

export async function cancelTicket(
  ctx: TicketOperationContext,
  id: string,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);
  if (existing.status === TicketStatus.CLOSED) {
    throw new BadRequestException('Este ticket já está fechado.');
  }

  const desk = await loadTicketDeskPolicy(ctx, existing.serviceDeskId);
  if (!desk) {
    throw new BadRequestException(
      'Invalid serviceDeskId: service desk does not exist',
    );
  }
  assertDeskAllowsCancel(desk);
  assertListedAgentMayMutate({
    desk,
    user: currentUser,
    actor: await deskActorFor(ctx, currentUser),
  });

  const closedStatus = desk.defaultClosedStatus ?? TicketStatus.CLOSED;
  // GH-710: update e audit numa transação; evento só sai após commit.
  const ticket = await ctx.prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.update({
      where: { id },
      data: { status: closedStatus, closedAt: new Date() },
      include: { requester: { select: { email: true } } },
    });
    await tx.ticketAudit.create({
      data: {
        action: 'cancelled',
        prevVal: existing.status,
        newVal: closedStatus,
        ticketId: id,
        userId: currentUser.id,
      },
    });
    return updated;
  });

  ctx.eventEmitter.emit('ticket.status_changed', {
    ticket,
    requesterEmail: ticket.requester?.email,
  });
  return ticket;
}
