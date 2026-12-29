import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PreAppointment, Prisma } from '@prisma/client';
import { workedMs } from './pre-appointment-clock';
import type { WorklogOperationContext } from './worklog-operation-context';

type CancelledEntry = {
  ticketId: string;
  id: string;
  authorId: string;
  startTime: Date;
  minutes: number;
};

export async function recordCancellation(
  db: Prisma.TransactionClient,
  userId: string,
  action: 'WORKLOG_CANCELLED' | 'PRE_APPOINTMENT_CANCELLED',
  { ticketId, id, authorId, startTime, minutes }: CancelledEntry,
) {
  // O histórico interno é visível sem a permissão de ver valores financeiros.
  await db.ticketAudit.create({
    data: {
      ticketId,
      userId,
      action,
      prevVal: id,
      newVal: JSON.stringify({ authorId, startTime, minutes }),
    },
  });
}

export function cancelTimer(
  ctx: WorklogOperationContext,
  pre: PreAppointment,
  userId: string,
) {
  return ctx.prisma.$transaction(async (db) => {
    // A conversão trava a mesma linha. Remover o pré convertido é só uma limpeza.
    await db.$queryRaw(
      Prisma.sql`SELECT id FROM "PreAppointment" WHERE id = ${pre.id} FOR UPDATE`,
    );
    const current = await db.preAppointment.findUnique({
      where: { id: pre.id },
    });
    if (
      !current ||
      current.ticketId !== pre.ticketId ||
      current.authorId !== pre.authorId
    )
      throw new NotFoundException('Pré-apontamento não encontrado no chamado');
    if (
      current.lockedReason &&
      !(await ctx.permissions.canEditWorklogStartTime(userId))
    )
      throw new ForbiddenException(
        'Este cronômetro foi encerrado pelo sistema e só muda com aprovação',
      );
    const converted = await db.worklog.findUnique({
      where: { sourcePreAppointmentId: pre.id },
      select: { id: true },
    });
    if (!converted) {
      const elapsed = current.ending
        ? current.ending.getTime() - current.beginning.getTime()
        : workedMs(current, new Date());
      await recordCancellation(db, userId, 'PRE_APPOINTMENT_CANCELLED', {
        id: current.id,
        authorId: current.authorId,
        ticketId: current.ticketId,
        startTime: current.beginning,
        minutes: Math.round(elapsed / 60_000),
      });
    }
    return db.preAppointment.delete({ where: { id: current.id } });
  });
}
