import { Prisma } from '@prisma/client';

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
) {}
