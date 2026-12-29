import { Prisma } from '@prisma/client';
import { technicalDueAt } from '../scheduling/technical-calendar';
import { inspectWindow } from './worklog-agenda-limit';

interface TechnicalWork {
  ticketId: string;
  authorId: string;
  startTime: Date;
  appointmentId?: string | null;
  approvalStatus?: string | null;
  sourcePreAppointmentId?: string | null;
}
export async function startTechnicalDeadline(
  db: Prisma.TransactionClient,
  work: TechnicalWork,
) {
  if (
    work.sourcePreAppointmentId ||
    (work.approvalStatus && work.approvalStatus !== 'APPROVED')
  )
    return;
  const { ticketId, authorId, startTime } = work;
  const { appointments, decision } = await inspectWindow(
    db,
    authorId,
    ticketId,
    startTime,
  );
  if (
    !decision.ok ||
    (work.appointmentId && work.appointmentId !== decision.appointmentId)
  )
    return;
  // A liberação para apontar em qualquer chamado não cria agenda para o SLA.
  if (
    !appointments.some(
      (a) => a.id === decision.appointmentId && a.ticketId === ticketId,
    )
  )
    return;

  // Compartilha a trava das revisões, compatível com as FKs dos apontamentos concorrentes.
  await db.$queryRaw(
    Prisma.sql`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR NO KEY UPDATE`,
  );
  const estimate = await db.technicalEstimate.findUnique({
    where: { ticketId },
    select: {
      minutes: true,
      startedAt: true,
      ticket: { select: { serviceDeskId: true } },
    },
  });
  if (!estimate || estimate.startedAt) return;
  await db.technicalEstimate.update({
    where: { ticketId },
    data: { startedAt: startTime },
  });
  await applyTechnicalDeadline(
    db,
    ticketId,
    estimate.ticket.serviceDeskId,
    startTime,
    estimate.minutes,
  );
}

export async function applyTechnicalDeadline(
  db: Prisma.TransactionClient,
  ticketId: string,
  serviceDeskId: string,
  startedAt: Date,
  minutes: number,
) {
  const windows = await db.businessHour.findMany({ where: { serviceDeskId } });
  const holidays = await db.holiday.findMany({ where: { serviceDeskId } });
  const resolveDeadline = technicalDueAt(startedAt, minutes, windows, holidays);
  await db.ticket.update({
    where: { id: ticketId },
    data: { resolveDeadline },
  });
  return resolveDeadline;
}
