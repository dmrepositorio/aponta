import { ConflictException, NotFoundException } from '@nestjs/common';
import { join } from 'path';
import { unlink } from 'fs/promises';
import { Prisma } from '@prisma/client';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  activeWorklogCount,
  TicketDeletionFacts,
  TicketDeletionReason,
  ticketDeletionReasons,
} from './ticket-deletion';
import { TicketOperationContext } from './ticket-operation-context';

/**
 * DMTE-560: exclusão definitiva. A permissão DELETE_TICKETS é conferida no controller (sem bypass de ADMIN);
 * aqui valem a visibilidade do GET e as regras do ticket.
 */
export async function removeTicket(
  ctx: TicketOperationContext,
  id: string,
  currentUser: CurrentUserPayload,
): Promise<{ id: string }> {
  await ctx.findOne(id, currentUser);
  const ticket = await ctx.prisma.ticket.findUnique({
    where: { id },
    select: {
      protocol: true,
      requester: { select: { organizationId: true } },
      attachments: { select: { filename: true } },
      worklogs: { select: { authorId: true, voidedAt: true } },
      preAppointments: { select: { authorId: true } },
      _count: { select: { subTickets: true } },
    },
  });
  if (!ticket) throw new NotFoundException(`Ticket with ID ${id} not found`);

  const reasons = ticketDeletionReasons(ticket);
  if (reasons.length > 0)
    throw await ticketDeletionConflict(ctx, id, ticket, reasons);

  try {
    await ctx.prisma.$transaction(async (tx) => {
      await tx.comment.deleteMany({ where: { ticketId: id } });
      await tx.ticketAudit.deleteMany({ where: { ticketId: id } });
      await tx.appointment.deleteMany({ where: { ticketId: id } });
      await tx.ticket.delete({ where: { id } });
    });
  } catch (error) {
    // Apontamento ou sub-ticket criado depois da checagem: a chave estrangeira recusa e a transação volta.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003'
    ) {
      throw new ConflictException(
        'Não é possível excluir o ticket: surgiu um apontamento ou sub-ticket durante a exclusão. Tente de novo.',
      );
    }
    throw error;
  }
  // Anexos e checklist saem por cascata no banco; o arquivo do anexo sai daqui.
  await Promise.all(
    ticket.attachments.map((attachment) =>
      unlink(join(process.cwd(), 'uploads', attachment.filename)).catch(
        () => undefined,
      ),
    ),
  );
  ctx.logger.log(`Ticket ${ticket.protocol} excluído por ${currentUser.id}`);
  return { id };
}

async function ticketDeletionConflict(
  ctx: TicketOperationContext,
  ticketId: string,
  ticket: TicketDeletionFacts & { protocol: string },
  reasons: TicketDeletionReason[],
) {
  const texts: string[] = [];
  const details: Record<string, unknown>[] = [];
  for (const code of reasons) {
    if (code === 'CLIENT_REQUESTER') {
      texts.push('foi aberto pelo cliente');
      details.push({ code });
    } else if (code === 'HAS_WORKLOGS') {
      const count = activeWorklogCount(ticket);
      const [worklogs, preAppointments] = await Promise.all([
        ctx.prisma.worklog.findMany({
          where: { ticketId, voidedAt: null },
          select: { id: true, startTime: true },
          orderBy: { startTime: 'asc' },
          take: 5,
        }),
        ctx.prisma.preAppointment.findMany({
          where: { ticketId },
          select: { id: true, beginning: true },
          orderBy: { beginning: 'asc' },
          take: 5,
        }),
      ]);
      const day = (date: Date) => date.toISOString().slice(0, 10);
      const items = [
        ...worklogs.map((w) => ({
          id: w.id,
          label: `Apontamento de ${day(w.startTime)}`,
        })),
        ...preAppointments.map((p) => ({
          id: p.id,
          label: `Pré-apontamento de ${day(p.beginning)}`,
        })),
      ].slice(0, 5);
      texts.push(
        `tem ${count} ${count === 1 ? 'apontamento' : 'apontamentos'}; remova-os antes (o apontamento faturado só é anulado e continua impedindo a exclusão)`,
      );
      details.push({ code, count, items });
    } else if (code === 'HAS_VOIDED_WORKLOGS') {
      const count = ticket.worklogs.filter(
        (worklog) => worklog.voidedAt,
      ).length;
      texts.push(
        count === 1
          ? 'tem 1 apontamento anulado, que fica registrado para auditoria e não sai'
          : `tem ${count} apontamentos anulados, que ficam registrados para auditoria e não saem`,
      );
      details.push({ code, count });
    } else {
      texts.push(
        `tem ${ticket._count.subTickets} ${ticket._count.subTickets === 1 ? 'sub-ticket' : 'sub-tickets'}; exclua ou desvincule-os antes`,
      );
      details.push({ code, count: ticket._count.subTickets });
    }
  }
  return new ConflictException({
    message: `Não é possível excluir o ticket ${ticket.protocol}: ${texts.join('; ')}.`,
    reasons: details,
  });
}
