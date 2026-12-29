import { Prisma } from '@prisma/client';
import { technicalDueAt } from '../scheduling/technical-calendar';

export function currentBooking(
  db: Prisma.TransactionClient,
  ticketId: string,
  userId: string,
) {
  return db.appointment.findFirst({
    where: { ticketId, userId, type: 'AGENDA' },
    orderBy: [{ startTime: 'desc' }, { id: 'desc' }],
    select: { id: true, startTime: true, endTime: true },
  });
}

export async function needsLateRelease(
  db: Prisma.TransactionClient,
  ticketId: string,
  authorId: string,
  received: Date,
) {
  // Serializa a decisão com o PLAY e a aprovação. A espera pela trava não conta como atraso.
  await db.$queryRaw(
    Prisma.sql`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR NO KEY UPDATE`,
  );
  const estimate = await db.technicalEstimate.findUnique({
    where: { ticketId },
    select: {
      startedAt: true,
      ticket: {
        select: {
          serviceDesk: { select: { businessHours: true, holidays: true } },
        },
      },
    },
  });
  if (!estimate || estimate.startedAt) return false;
  const booking = await currentBooking(db, ticketId, authorId);
  if (!booking || booking.endTime > received) return false;
  const { businessHours, holidays } = estimate.ticket.serviceDesk;
  return (
    received >= technicalDueAt(booking.endTime, 480, businessHours, holidays)
  );
}
