import { unlink } from 'fs/promises';
import { join } from 'path';
import { recordCancellation } from './technical-cancellation';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorklogDto } from './dto/create-worklog.dto';
import { CreatePreAppointmentDto } from './dto/create-pre-appointment.dto';
import { StopPreAppointmentDto } from './dto/stop-pre-appointment.dto';
import { CommentsService } from '../comments/comments.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { DeskAccess } from '../service-desks/desk-access';
import { TicketsService } from '../tickets/tickets.service';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { ScopeAccess } from '../core/security/scope-access';
import { WorklogApprovalsService } from './worklog-approvals.service';
import {
  AUTHOR_SELECT,
  worklogCan,
  WorklogOperationContext,
  worklogTicketWhere,
} from './worklog-operation-context';
import { commercialContext } from './worklog-commercial-context';
import { createWorklog } from './worklog-creation';
import { maskValue } from './worklog-value-mask';
import {
  createPreAppointment,
  deletePreAppointment,
  findPreAppointments,
  pausePreAppointment,
  resumePreAppointment,
  stopPreAppointment,
} from './worklog-pre-appointments';

/**
 * Fachada dos apontamentos. As regras ficam nos arquivos `worklog-*.ts` (#623): contexto,
 * comercial, janela e limite da agenda, pré-apontamentos, lançamento, valoração e máscara de
 * valor. Aqui ficam a injeção, a assinatura pública que controllers e specs usam e as operações
 * curtas (contratos elegíveis, empresa comercial, listagem, exclusão e auditoria).
 */
@Injectable()
export class WorklogsService {
  private readonly logger = new Logger(WorklogsService.name);
  private readonly operations: WorklogOperationContext;
  constructor(
    private readonly prisma: PrismaService,
    // Comentários, chamados e liberações só são lidos pelas operações (via `operations`).
    commentsService: CommentsService,
    ticketsService: TicketsService,
    private readonly permissions: PermissionsService,
    private readonly flags: FeatureFlagsService,
    approvals: WorklogApprovalsService,
    // Fica como propriedade porque scope-injection.rbac-2e1.spec.ts confere `service['deskAccess']`.
    @Optional() private readonly deskAccess?: DeskAccess,
    // Fica como propriedade porque scope-injection.rbac-2e2.spec.ts confere `service['scope']`.
    @Optional() private readonly scope?: ScopeAccess,
  ) {
    this.operations = {
      prisma,
      commentsService,
      ticketsService,
      permissions,
      flags,
      approvals,
      deskAccess: this.deskAccess,
      scope: this.scope,
      logger: this.logger,
    };
  }

  async eligibleContracts(
    ticketId: string,
    startTime: string,
    endTime: string,
    user: CurrentUserPayload,
  ) {
    if (!(await worklogCan(this.operations, 'OPERATE', user))) {
      throw new ForbiddenException('Acesso negado');
    }
    const start = new Date(startTime);
    const end = new Date(endTime);
    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      throw new BadRequestException('Informe um intervalo válido');
    }
    const canViewValues = await this.permissions.canViewTicketValues(user.id);
    const showRate =
      (await worklogCan(this.operations, 'CONTRACT_RATE', user)) &&
      canViewValues;
    return this.prisma.$transaction(async (database) => {
      const { contracts } = await commercialContext(
        this.operations,
        database,
        ticketId,
        user,
        start,
        end,
      );
      return contracts.map((contract) => ({
        id: contract.id,
        name: contract.name,
        type: contract.type,
        organizationId: contract.organizationId,
        active: contract.active,
        approved: contract.approved,
        startsAt: contract.startsAt,
        endsAt: contract.endsAt,
        includedMinutes: contract.includedMinutes,
        hoursLimit: contract.hoursLimit,
        excessHourlyRateCents: showRate ? contract.excessHourlyRateCents : null,
      }));
    });
  }

  create(
    ticketId: string,
    dto: CreateWorklogDto,
    currentUser: CurrentUserPayload,
  ) {
    return createWorklog(this.operations, ticketId, dto, currentUser);
  }

  async setCommercialOrganization(
    ticketId: string,
    organizationId: string,
    user: CurrentUserPayload,
  ) {
    if (!(await worklogCan(this.operations, 'COMMERCIAL_ORGANIZATION', user)))
      throw new ForbiddenException(
        'Apenas admin pode regularizar a empresa comercial',
      );
    return this.prisma.$transaction(async (database) => {
      await database.$queryRaw(
        Prisma.sql`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR UPDATE`,
      );
      const ticket = await database.ticket.findUnique({
        where: { id: ticketId },
      });
      if (!ticket) throw new NotFoundException('Chamado não encontrado');
      if (ticket.commercialOrganizationId === organizationId) return ticket;
      if (await database.worklog.count({ where: { ticketId } }))
        throw new BadRequestException(
          'Chamado com apontamentos não pode mudar de empresa comercial',
        );
      await database.$queryRaw(
        Prisma.sql`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
      );
      const linked = await database.serviceDesk.findFirst({
        where: {
          id: ticket.serviceDeskId,
          active: true,
          organizations: { some: { id: organizationId } },
        },
        select: { id: true },
      });
      if (!linked)
        throw new BadRequestException(
          'Vincule a empresa à mesa antes de regularizar o chamado',
        );
      return database.ticket.update({
        where: { id: ticketId },
        data: { commercialOrganizationId: organizationId },
      });
    });
  }

  async findByTicket(ticketId: string, currentUser: CurrentUserPayload) {
    const ticket = await this.prisma.ticket.findUnique({
      where: {
        id: ticketId,
        AND: [await worklogTicketWhere(this.operations, currentUser)],
      },
    });

    if (!ticket) {
      throw new NotFoundException(`Chamado com ID ${ticketId} não encontrado`);
    }

    if (!(await worklogCan(this.operations, 'OPERATE', currentUser))) {
      throw new ForbiddenException(
        'Clientes não têm permissão para visualizar apontamentos de horas',
      );
    }

    const logs = await this.prisma.worklog.findMany({
      where: { ticketId, voidedAt: null },
      include: {
        attachments: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            fileUrl: true,
          },
          orderBy: { createdAt: 'asc' as const },
        },
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const canViewValues = await this.permissions.canViewTicketValues(
      currentUser.id,
    );
    return logs.map((log) => maskValue(log, canViewValues));
  }

  async delete(
    ticketId: string,
    worklogId: string,
    currentUser: CurrentUserPayload,
  ) {
    await this.findByTicket(ticketId, currentUser);
    const worklog = await this.prisma.worklog.findUnique({
      where: { id: worklogId },
    });

    if (!worklog || worklog.ticketId !== ticketId) {
      throw new NotFoundException(
        `Apontamento com ID ${worklogId} não encontrado no chamado`,
      );
    }

    if (
      worklog.authorId !== currentUser.id &&
      !(await worklogCan(this.operations, 'REMOVE_ANY', currentUser))
    ) {
      throw new ForbiddenException(
        'Você não tem permissão para remover o apontamento de outro usuário',
      );
    }

    let orphaned: { filename: string }[] = [];
    const deleted = await this.prisma.$transaction(async (database) => {
      if (worklog.contractId) {
        await database.$queryRaw(
          Prisma.sql`SELECT id FROM "Contract" WHERE id = ${worklog.contractId} FOR UPDATE`,
        );
      }
      const auditCancellation = this.flags.isEnabled('technical-estimates');
      // Também serializa cancelamentos sem contrato, sem depender da trava financeira.
      if (auditCancellation)
        await database.$queryRaw(
          Prisma.sql`SELECT id FROM "Worklog" WHERE id = ${worklogId} FOR UPDATE`,
        );
      const current = await database.worklog.findUnique({
        where: { id: worklogId },
      });
      if (!current) throw new NotFoundException('Apontamento não encontrado');
      if (current.voidedAt) return current;
      if (auditCancellation)
        await recordCancellation(
          database,
          currentUser.id,
          'WORKLOG_CANCELLED',
          current,
        );
      const snapshot = current.valuationSnapshot as { version?: number } | null;
      if (snapshot?.version === 2) {
        return database.worklog.update({
          where: { id: worklogId },
          data: { voidedAt: new Date(), voidedBy: currentUser.id },
        });
      }
      // Issue 732: o anexo só do apontamento sai com ele; com SET NULL viraria anexo comum do chamado.
      const own = { worklogId, commentId: null };
      orphaned = await database.ticketAttachment.findMany({
        where: own,
        select: { filename: true },
      });
      await database.ticketAttachment.deleteMany({ where: own });
      return database.worklog.delete({ where: { id: worklogId } });
    });
    await Promise.all(
      orphaned.map((file) =>
        unlink(join(process.cwd(), 'uploads', file.filename)).catch(() => {
          // o arquivo pode já ter saído do disco
        }),
      ),
    );
    return maskValue(
      deleted,
      await this.permissions.canViewTicketValues(currentUser.id),
    );
  }

  async auditByTicket(ticketId: string, currentUser: CurrentUserPayload) {
    // Lote 2j (#592): desligada, só ADMIN; ligada, AUDIT_WORKLOGS. Ver valores segue exigido nos dois modos.
    const mayAudit = this.flags.isRbacPermissionOnly()
      ? await this.permissions.hasPermission(currentUser.id, 'AUDIT_WORKLOGS')
      : currentUser.role === Role.ADMIN;
    if (
      !mayAudit ||
      !(await this.permissions.canViewTicketValues(currentUser.id))
    ) {
      throw new ForbiddenException(
        'Auditoria restrita ao administrador com permissão de ver valores',
      );
    }
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundException('Chamado não encontrado');
    return this.prisma.worklog.findMany({
      where: { ticketId },
      orderBy: { createdAt: 'desc' },
      include: { author: AUTHOR_SELECT },
    });
  }

  createPreAppointment(
    ticketId: string,
    dto: CreatePreAppointmentDto,
    currentUser: CurrentUserPayload,
  ) {
    return createPreAppointment(this.operations, ticketId, dto, currentUser);
  }

  findPreAppointments(ticketId: string, currentUser: CurrentUserPayload) {
    return findPreAppointments(this.operations, ticketId, currentUser);
  }

  stopPreAppointment(
    ticketId: string,
    preAppointmentId: string,
    dto: StopPreAppointmentDto,
    currentUser: CurrentUserPayload,
  ) {
    return stopPreAppointment(
      this.operations,
      ticketId,
      preAppointmentId,
      dto,
      currentUser,
    );
  }

  /** DMTE-462 T4: a pausa fica gravada no servidor; o tempo parado não conta como trabalhado. */
  pausePreAppointment(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    return pausePreAppointment(
      this.operations,
      ticketId,
      preAppointmentId,
      currentUser,
    );
  }

  resumePreAppointment(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    return resumePreAppointment(
      this.operations,
      ticketId,
      preAppointmentId,
      currentUser,
    );
  }

  deletePreAppointment(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    return deletePreAppointment(
      this.operations,
      ticketId,
      preAppointmentId,
      currentUser,
    );
  }
}
