import { Injectable, Logger } from '@nestjs/common';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeskAccess } from '../service-desks/desk-access';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { technicalDueAt } from '../scheduling/technical-calendar';
import { approvalTicketScope } from './technical-approval-scope';
import { currentBooking } from './technical-delay';
import {
  reminderConsultant,
  reminderManagers,
} from './technical-reminders-access';

const BATCH_SIZE = 50;
type Candidate = { id: string; userId: string; ticketId: string | null };
const missing: Prisma.TicketWhereInput = {
  status: { notIn: ['RESOLVED', 'CLOSED'] },
  closedAt: null,
  serviceDesk: { active: true },
  OR: [{ technicalEstimate: null }, { technicalEstimate: { startedAt: null } }],
  worklogs: { none: { voidedAt: null } },
  preAppointments: { none: {} },
};

@Injectable()
export class TechnicalRemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly notifications: NotificationsService,
    private readonly scope: ScopeAccess,
    private readonly desks: DeskAccess,
  ) {}
  private readonly logger = new Logger(TechnicalRemindersService.name);
  private afterId?: string;

  @Cron(CronExpression.EVERY_MINUTE, { waitForCompletion: true })
  async checkPendingBookings() {
    await this.run();
  }

  async run(now = new Date()): Promise<number> {
    if (!this.flags.isEnabled('technical-estimates')) return 0;
    const policy = await this.prisma.technicalReminderPolicy.findUnique({
      where: { id: 1 },
    });
    if (!policy) return 0;
    // Cursor por chave evita que agendas ainda pendentes monopolizem o lote seguinte.
    const candidates = await this.prisma.appointment.findMany({
      where: {
        type: 'AGENDA',
        ticketId: { not: null },
        ticket: missing,
        createdAt: { gte: policy.enabledFrom },
        endTime: { lte: new Date(now.getTime() - 240 * 60000) },
        ...(this.afterId ? { id: { gt: this.afterId } } : {}),
      },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
      select: { id: true, userId: true, ticketId: true },
    });
    this.afterId =
      candidates.length === BATCH_SIZE
        ? candidates[candidates.length - 1].id
        : undefined;
    let count = 0;
    for (const candidate of candidates) {
      try {
        count += await this.prisma.$transaction((db) =>
          this.check(db, candidate, now),
        );
      } catch {
        this.logger.error(
          `Falha ao verificar pendência da agenda ${candidate.id}`,
        );
      }
    }
    return count;
  }

  private async check(
    db: Prisma.TransactionClient,
    candidate: Candidate,
    now: Date,
  ) {
    const { ticketId, userId, id } = candidate;
    if (!ticketId) return 0;
    // Mesma ordem do lançamento manual. A trava do chamado espera as FKs dos registros em curso.
    await db.$queryRaw(
      Prisma.sql`SELECT id FROM "Appointment" WHERE id = ${id} FOR SHARE`,
    );
    await db.$queryRaw(
      Prisma.sql`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR UPDATE`,
    );
    const booking = await currentBooking(db, ticketId, userId);
    if (!booking || booking.id !== id || booking.endTime > now) return 0;
    const unavailable = await db.appointment.findFirst({
      where: {
        userId,
        type: { in: ['ABSENCE', 'VACATION'] },
        startTime: { lt: booking.endTime },
        endTime: { gt: booking.startTime },
      },
      select: { id: true },
    });
    if (unavailable) return 0;
    const consultant = await reminderConsultant(
      db,
      userId,
      this.flags.isRbacPermissionOnly(),
    );
    if (!consultant) return 0;
    const visible = await approvalTicketScope(
      consultant,
      this.scope,
      this.desks,
    );
    if (!visible) return 0;
    const ticket = await db.ticket.findFirst({
      where: { id: ticketId, AND: [missing, visible] },
      select: {
        protocol: true,
        serviceDeskId: true,
        serviceDesk: { select: { businessHours: true, holidays: true } },
      },
    });
    if (!ticket) return 0;
    const { businessHours, holidays } = ticket.serviceDesk;
    const due = (minutes: number) =>
      technicalDueAt(booking.endTime, minutes, businessHours, holidays);
    if (now < due(240)) return 0;
    const key = JSON.stringify([
      ticketId,
      userId,
      id,
      booking.endTime.toISOString(),
    ]);
    const link = `/tickets/${ticketId}`;
    const notified = await this.notifications.notifyOnce(
      db,
      [userId],
      {
        type: 'WORKLOG_FIRST_MISSING',
        link,
        title: `Apontamento pendente · ${ticket.protocol}`,
        body: 'Já passaram 4 horas úteis desde o fim da agenda. Registre o atendimento no chamado.',
      },
      key + ':4h',
    );
    if (now < due(480)) return notified;
    const managers = await reminderManagers(
      db,
      ticket.serviceDeskId,
      userId,
      this.flags.isRbacPermissionOnly(),
    );
    const recipients: string[] = [];
    for (const supervisor of managers) {
      const scope = await approvalTicketScope(
        supervisor,
        this.scope,
        this.desks,
      );
      if (
        scope &&
        (await db.ticket.findFirst({
          where: { id: ticketId, AND: [missing, scope] },
          select: { id: true },
        }))
      )
        recipients.push(supervisor.id);
    }
    if (!recipients.length) return notified;
    return (
      notified +
      (await this.notifications.notifyOnce(
        db,
        recipients,
        {
          type: 'WORKLOG_FIRST_MISSING',
          link,
          title: `Atendimento sem apontamento · ${ticket.protocol}`,
          body: `${consultant.name} ainda não registrou o atendimento após 8 horas úteis do fim da agenda.`,
        },
        key + ':8h',
      ))
    );
  }
}
