import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { evaluateWorklogWindow, WINDOW_LEAD_MS } from './agenda-window';
import { EntryBreak } from './worklog-approval';

// Janela da agenda e limite de horas por agenda (DMTE-462), usados pelo lançamento e pelo
// PLAY do cronômetro (#623: saiu do WorklogsService sem mudar o texto).

/** DMTE-462 T2: agendas do autor perto do instante e a decisão da janela (agenda que vale, ausência ou sem agenda). */
export async function inspectWindow(
  db: Pick<Prisma.TransactionClient, 'appointment'>,
  userId: string,
  ticketId: string,
  at: Date,
) {
  const appointments = await db.appointment.findMany({
    where: {
      userId,
      endTime: { gte: at },
      startTime: { lte: new Date(at.getTime() + WINDOW_LEAD_MS) },
    },
  });
  return {
    appointments,
    decision: evaluateWorklogWindow(appointments, ticketId, at),
  };
}

export function windowRefusal(reason: 'NO_AGENDA' | 'ABSENCE') {
  return new ForbiddenException(
    reason === 'ABSENCE'
      ? 'Ausência ou férias neste período: não é possível apontar'
      : 'Sem agenda deste ticket neste horário. Peça ao gerente para agendar ou liberar o apontamento',
  );
}

/** DMTE-462 T2: recusa sem agenda ou em ausência/férias; usada pelo PLAY, que nunca vira liberação. */
export async function windowFor(
  db: Pick<Prisma.TransactionClient, 'appointment'>,
  userId: string,
  ticketId: string,
  at: Date,
) {
  const { decision } = await inspectWindow(db, userId, ticketId, at);
  if (!decision.ok) throw windowRefusal(decision.reason);
  return decision;
}

/** DMTE-462 T5: o que quebrou a janela, para o texto de quem libera (período de ausência ou a agenda mais próxima). */
export async function windowBreak(
  db: Pick<Prisma.TransactionClient, 'appointment'>,
  userId: string,
  ticketId: string,
  at: Date,
  found: {
    appointments: Array<{ type: string; startTime: Date; endTime: Date }>;
    decision: { ok: boolean };
  },
): Promise<EntryBreak> {
  const absence = found.appointments.find(
    (a) => a.type !== 'AGENDA' && a.startTime <= at && at <= a.endTime,
  );
  if (absence) return { kind: 'ABSENCE', startsAt: at, absence };
  const where = { userId, type: 'AGENDA' as const, ticketId };
  const [before] = await db.appointment.findMany({
    where: { ...where, startTime: { lte: at } },
    orderBy: { startTime: 'desc' },
    take: 1,
  });
  const [after] = await db.appointment.findMany({
    where: { ...where, startTime: { gt: at } },
    orderBy: { startTime: 'asc' },
    take: 1,
  });
  const distance = (a: { startTime: Date; endTime: Date }) =>
    Math.min(
      Math.abs(a.startTime.getTime() - at.getTime()),
      Math.abs(a.endTime.getTime() - at.getTime()),
    );
  const nearest = [before, after]
    .filter(Boolean)
    .sort((a, b) => distance(a) - distance(b))[0];
  return {
    kind: 'NO_AGENDA',
    startsAt: at,
    ...(nearest
      ? {
          nearest: { startTime: nearest.startTime, endTime: nearest.endTime },
        }
      : {}),
  };
}

/** Serializa PLAYs e lançamentos da mesma agenda: a soma e o cronômetro aberto são conferidos com a linha travada. */
export async function lockAppointment(
  db: Prisma.TransactionClient,
  appointmentId: string,
) {
  await db.$queryRaw(
    Prisma.sql`SELECT id FROM "Appointment" WHERE id = ${appointmentId} FOR UPDATE`,
  );
}

/** Soma por agenda não passa do limite; `null` = sem limite (compromisso que ignora a regra). Devolve o excesso, se houver. */
export async function limitBreak(
  db: Pick<Prisma.TransactionClient, 'worklog'>,
  appointmentId: string,
  limitMinutes: number | null,
  minutes: number,
): Promise<Extract<EntryBreak, { kind: 'LIMIT' }> | null> {
  if (limitMinutes === null) return null;
  const { _sum } = await db.worklog.aggregate({
    _sum: { minutes: true },
    where: { appointmentId, voidedAt: null },
  });
  const used = _sum.minutes ?? 0;
  return used + minutes > limitMinutes
    ? {
        kind: 'LIMIT',
        limitMinutes,
        usedMinutes: used,
        entryMinutes: minutes,
      }
    : null;
}

export function limitExceeded() {
  return new BadRequestException('Limite de horas da agenda excedido');
}

export async function assertWithinLimit(
  db: Pick<Prisma.TransactionClient, 'worklog'>,
  appointmentId: string,
  limitMinutes: number | null,
  minutes: number,
) {
  if (await limitBreak(db, appointmentId, limitMinutes, minutes))
    throw limitExceeded();
}
