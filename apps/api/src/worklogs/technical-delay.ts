import { Prisma } from '@prisma/client';
export async function needsLateRelease(
  db: Prisma.TransactionClient,
  ticketId: string,
  authorId: string,
  received: Date,
) {
  return false;
}
