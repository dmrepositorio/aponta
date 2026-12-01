import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Logger,
  Optional,
} from '@nestjs/common';
import { AttendanceType, Prisma, Role, ValuationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorklogDto } from './dto/create-worklog.dto';
import { CreatePreAppointmentDto } from './dto/create-pre-appointment.dto';
import { StopPreAppointmentDto } from './dto/stop-pre-appointment.dto';
import { CommentsService } from '../comments/comments.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { DeskAccess } from '../service-desks/desk-access';
import { TicketsService } from '../tickets/tickets.service';
import { PermissionsService } from '../permissions/permissions.service';
import { allocateCommercialSegments } from './commercial-valuation';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { ScopeAccess } from '../core/security/scope-access';
import { WorklogApprovalsService } from './worklog-approvals.service';
import { explainEntryBreak, explainSystemClosed } from './worklog-approval';
import { WorklogCapability } from './worklog-access';
import {
  AUTHOR_SELECT,
  worklogCan,
  WorklogOperationContext,
  worklogTicketWhere,
} from './worklog-operation-context';
import {
  commercialContext,
  contractCovers,
} from './worklog-commercial-context';
import {
  inspectWindow,
  limitBreak,
  limitExceeded,
  lockAppointment,
  windowBreak,
  windowRefusal,
} from './worklog-agenda-limit';
import {
  createPreAppointment,
  deletePreAppointment,
  findPreAppointments,
  pausePreAppointment,
  resumePreAppointment,
  stopPreAppointment,
} from './worklog-pre-appointments';

/**
 * Fachada dos apontamentos. As regras vão saindo para arquivos `worklog-*.ts` (#623: contexto,
 * comercial, janela e limite da agenda, pré-apontamentos; o lançamento e o resto ficam para a
 * #623 parte 2). Aqui ficam a injeção e a assinatura pública que controllers e specs usam.
 */
@Injectable()
export class WorklogsService {
  private readonly logger = new Logger(WorklogsService.name);
  private readonly operations: WorklogOperationContext;
  constructor(
    private readonly prisma: PrismaService,
    private readonly commentsService: CommentsService,
    private readonly ticketsService: TicketsService,
    private readonly permissions: PermissionsService,
    private readonly flags: FeatureFlagsService,
    private readonly approvals: WorklogApprovalsService,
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
      deskAccess,
      scope: this.scope,
      logger: this.logger,
    };
  }

  /** #542: decisão por perfil (flag desligada) ou por permissão (ligada); ver worklog-access.ts. */
  private can(capability: WorklogCapability, user: { id: string; role: Role }) {
    return worklogCan(this.operations, capability, user);
  }

  /** Escopo de chamados: pelo ScopeAccess (flag ligada = permissoes) ou, sem ele, pelo perfil. */
  private ticketWhere(user: CurrentUserPayload) {
    return worklogTicketWhere(this.operations, user);
  }

  async eligibleContracts(
    ticketId: string,
    startTime: string,
    endTime: string,
    user: CurrentUserPayload,
  ) {
    if (!(await this.can('OPERATE', user))) {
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
    const showRate = (await this.can('CONTRACT_RATE', user)) && canViewValues;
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

  async create(
    ticketId: string,
    dto: CreateWorklogDto,
    currentUser: CurrentUserPayload,
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId, AND: [await this.ticketWhere(currentUser)] },
      include: {
        requester: { include: { organization: true } },
        serviceDesk: {
          select: {
            listedGroupsOnly: true,
            agents: { select: { id: true } },
            agentGroups: { select: { members: { select: { id: true } } } },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException(`Chamado com ID ${ticketId} não encontrado`);
    }

    if (!(await this.can('OPERATE', currentUser))) {
      throw new ForbiddenException(
        'Clientes não têm permissão para registrar apontamentos',
      );
    }

    if (ticket.serviceDesk) {
      assertListedAgentMayMutate({
        desk: ticket.serviceDesk,
        user: currentUser,
        actor: await this.deskAccess?.resolve(currentUser),
      });
    }

    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new BadRequestException('Horário de início ou término inválido');
    }

    if (end <= start) {
      throw new BadRequestException(
        'O horário de término deve ser posterior ao horário de início',
      );
    }

    const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
    if (minutes < 1 || minutes > 525600) {
      throw new BadRequestException(
        'O apontamento deve ter entre 1 minuto e 1 ano',
      );
    }

    let authorId = currentUser.id;

    if (await this.can('ON_BEHALF', currentUser)) {
      if (dto.authorId) {
        const targetUser = await this.prisma.user.findUnique({
          where: { id: dto.authorId },
        });
        if (!targetUser) {
          throw new NotFoundException(`Usuário ${dto.authorId} não encontrado`);
        }
        if (!(await this.can('OPERATE', targetUser))) {
          throw new BadRequestException(
            'O autor do apontamento deve ser um técnico',
          );
        }
        authorId = dto.authorId;
      }
    } else {
      if (dto.authorId && dto.authorId !== currentUser.id) {
        throw new ForbiddenException(
          'Técnicos só podem registrar apontamento de horas para si mesmos',
        );
      }
    }

    const description = dto.description.trim();
    if (!description)
      throw new BadRequestException('Informe a descrição do apontamento');
    const valuationType = dto.valuationType ?? ValuationType.CONTRACT;
    if (
      valuationType === ValuationType.GUARANTEE &&
      !(await this.can('GUARANTEE', currentUser))
    ) {
      throw new ForbiddenException('Sem permissão para lançar garantia');
    }
    const courtesy =
      valuationType === ValuationType.GUARANTEE ||
      valuationType === ValuationType.BONUS;
    const billable = courtesy ? false : (dto.billable ?? true);
    if (courtesy && dto.billable === true) {
      throw new BadRequestException(
        'Garantia ou bonificação não pode ser faturável',
      );
    }
    if (
      valuationType === ValuationType.BONUS &&
      !(await this.can('BONUS', currentUser))
    ) {
      throw new ForbiddenException('Somente admin pode autorizar bonificação');
    }
    if (
      courtesy &&
      (!dto.bonusReason?.trim() || dto.bonusReason.trim().length > 1000)
    ) {
      throw new BadRequestException(
        'Informe o motivo da garantia ou bonificação (até 1000 caracteres)',
      );
    }
    if (valuationType === ValuationType.CONTRACT && !billable) {
      throw new BadRequestException(
        'Use Garantia ou Bonificação com motivo para horas não faturáveis',
      );
    }
    if (
      valuationType === ValuationType.MANUAL &&
      (!(await this.can('MANUAL_VALUE', currentUser)) ||
        !(await this.permissions.canViewTicketValues(currentUser.id)))
    ) {
      throw new ForbiddenException(
        'Somente admin com permissão de ver valores pode informar valor manual',
      );
    }
    if (
      valuationType === ValuationType.MANUAL &&
      (dto.value == null ||
        !Number.isFinite(dto.value) ||
        dto.value < 0 ||
        Math.round(dto.value * 100) > 2147483647 ||
        (!billable && dto.value > 0))
    ) {
      throw new BadRequestException(
        'Informe um valor manual válido e faturável',
      );
    }
    // DMTE-462: sem a permissão, o cronômetro só converte com os horários dele e o manual precisa de uma agenda.
    const canEditStart = await this.permissions.canEditWorklogStartTime(
      currentUser.id,
    );
    // DMTE-462 T5: com a flag ligada, o que quebra a regra vira pendente de liberação em vez de recusa.
    const approvalsOn = this.flags.isEnabled('liberacoes-apontamento');
    let approval: {
      type: 'LANCAMENTO' | 'CRONOMETRO_ENCERRADO';
      reason: string;
    } | null = null;
    let appointmentId: string | null = null;
    const afterCommit: Array<() => void> = [];
    const worklog = await this.prisma.$transaction(
      async (database) => {
        if (!canEditStart && !dto.preAppointmentId) {
          const found = await inspectWindow(
            database,
            authorId,
            ticketId,
            start,
          );
          if (found.decision.ok) {
            await lockAppointment(database, found.decision.appointmentId);
            const over = await limitBreak(
              database,
              found.decision.appointmentId,
              found.decision.limitMinutes,
              minutes,
            );
            if (over) {
              if (!approvalsOn) throw limitExceeded();
              approval = {
                type: 'LANCAMENTO',
                reason: explainEntryBreak(over),
              };
            }
            appointmentId = found.decision.appointmentId;
          } else if (approvalsOn) {
            approval = {
              type: 'LANCAMENTO',
              reason: explainEntryBreak(
                await windowBreak(database, authorId, ticketId, start, found),
              ),
            };
          } else {
            throw windowRefusal(found.decision.reason);
          }
        }
        const valuation = await this.computeValuation(
          database,
          dto,
          valuationType,
          billable,
          start,
          end,
          ticketId,
          currentUser,
          authorId,
        );
        let source: Prisma.InputJsonObject = {};
        if (dto.preAppointmentId) {
          if (!dto.contractId)
            throw new BadRequestException(
              'Selecione explicitamente o contrato ao converter o cronômetro',
            );
          await database.$queryRaw(
            Prisma.sql`SELECT id FROM "PreAppointment" WHERE id = ${dto.preAppointmentId} FOR UPDATE`,
          );
          const pre = await database.preAppointment.findUnique({
            where: { id: dto.preAppointmentId },
          });
          if (
            !pre ||
            pre.ticketId !== ticketId ||
            pre.authorId !== authorId ||
            !pre.ending
          ) {
            throw new BadRequestException(
              'Pré-apontamento encerrado do mesmo chamado e autor é obrigatório',
            );
          }
          if (
            await database.worklog.findUnique({
              where: { sourcePreAppointmentId: pre.id },
            })
          ) {
            throw new BadRequestException(
              'Este pré-apontamento já foi convertido',
            );
          }
          // O formulário trabalha em HH:mm, então a comparação é no minuto.
          const sameMinute = (a: Date, b: Date) =>
            Math.floor(a.getTime() / 60000) === Math.floor(b.getTime() / 60000);
          if (
            !canEditStart &&
            (!sameMinute(start, pre.beginning) || !sameMinute(end, pre.ending))
          ) {
            throw new ForbiddenException(
              'Sem permissão para alterar a hora inicial ou final do cronômetro',
            );
          }
          if (pre.appointmentId) {
            if (!canEditStart) {
              // Com a linha da agenda travada, duas conversões não passam juntas pelo mesmo limite.
              await lockAppointment(database, pre.appointmentId);
              if (approvalsOn && pre.lockedReason) {
                // O sistema encerrou o cronômetro: o início e o fim ficam como estão e a conversão depende de liberação.
                approval = {
                  type: 'CRONOMETRO_ENCERRADO',
                  reason: explainSystemClosed(pre.lockedReason, {
                    limitMinutes: pre.limitMinutes ?? null,
                  }),
                };
              } else {
                const over = await limitBreak(
                  database,
                  pre.appointmentId,
                  pre.limitMinutes ?? null,
                  minutes,
                );
                if (over) {
                  if (!approvalsOn) throw limitExceeded();
                  approval = {
                    type: 'LANCAMENTO',
                    reason: explainEntryBreak(over),
                  };
                }
              }
            }
            appointmentId = pre.appointmentId;
          }
          source = {
            sourcePreAppointmentId: pre.id,
            sourceBeginning: pre.beginning.toISOString(),
            sourceEnding: pre.ending.toISOString(),
            sourceContractId: pre.contractId,
            sourceContractChanged: pre.contractId !== valuation.contractId,
          };
        }
        const data: Prisma.WorklogUncheckedCreateInput = {
          ticketId,
          authorId,
          description,
          minutes,
          startTime: start,
          endTime: end,
          attendanceType: dto.attendanceType ?? AttendanceType.REMOTE,
          billable,
          valuationType,
          bonusReason: courtesy ? dto.bonusReason!.trim() : null,
          ...valuation,
          sourcePreAppointmentId: dto.preAppointmentId ?? null,
          ...(appointmentId ? { appointmentId } : {}),
          ...(approval
            ? {
                approvalType: approval.type,
                approvalStatus: 'PENDING' as const,
                approvalReason: approval.reason,
                approvalRequestedBy: currentUser.id,
              }
            : {}),
          valuationSnapshot: { ...valuation.valuationSnapshot, ...source },
        };

        const saved = await database.worklog.create({
          data,
          include: {
            author: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        });

        if (dto.nextStageId) {
          await this.ticketsService
            .withTransaction(database, afterCommit)
            .changeStage(ticketId, dto.nextStageId, currentUser);
        }

        if (dto.sendAsReply) {
          await this.commentsService
            .withTransaction(database, afterCommit)
            .create(
              ticketId,
              { content: description, isInternal: false },
              currentUser,
            );
        }

        return saved;
      },
      { timeout: 15000 },
    );
    afterCommit.forEach((effect) => {
      try {
        effect();
      } catch {
        this.logger.error('Falha ao publicar evento de apontamento já salvo');
      }
    });
    if (approval) {
      // Já gravado: o aviso não pode desfazer nem atrasar o apontamento (o serviço registra a falha).
      void this.approvals
        .notifyPending(worklog)
        .catch(() => this.logger.error('Falha ao avisar a liberação pendente'));
    }
    return this.maskValue(
      worklog,
      await this.permissions.canViewTicketValues(currentUser.id),
    );
  }

  private async computeValuation(
    database: Prisma.TransactionClient,
    dto: CreateWorklogDto,
    valuationType: ValuationType,
    billable: boolean,
    start: Date,
    end: Date,
    ticketId: string,
    user: CurrentUserPayload,
    authorId: string,
  ) {
    const { ticket, organizationId, contracts } = await commercialContext(
      this.operations,
      database,
      ticketId,
      user,
      start,
      end,
      dto.contractId,
    );
    if (contracts.length > 1)
      throw new BadRequestException('Selecione o contrato para o apontamento');
    if (!contracts.length)
      throw new BadRequestException(
        'Nenhum contrato aprovado e vigente cobre esta empresa e mesa; regularize o cadastro',
      );
    const contract = contracts[0];
    await database.$queryRaw(
      Prisma.sql`SELECT id FROM "Contract" WHERE id = ${contract.id} FOR UPDATE`,
    );
    const current = await database.contract.findUniqueOrThrow({
      where: { id: contract.id },
      include: {
        terms: true,
        lifecycleEvents: {
          orderBy: [{ effectiveFrom: 'asc' }, { createdAt: 'asc' }],
        },
        serviceDesks: { select: { id: true } },
      },
    });
    if (
      !contractCovers(current, organizationId, ticket.serviceDeskId, start, end)
    )
      throw new BadRequestException('Contrato não está mais elegível');
    // The same User lock is held by append-only cost changes.
    await database.$queryRaw(
      Prisma.sql`SELECT id FROM "User" WHERE id = ${authorId} FOR UPDATE`,
    );
    const costRates = await database.technicianCostRate.findMany({
      where: { userId: authorId, effectiveFrom: { lt: end } },
      orderBy: { effectiveFrom: 'asc' },
    });
    const previous =
      billable && valuationType === ValuationType.CONTRACT
        ? await database.worklog.findMany({
            where: {
              contractId: contract.id,
              valuationType: ValuationType.CONTRACT,
              billable: true,
              voidedAt: null,
            },
            select: { valuationSnapshot: true },
          })
        : [];
    const priorSegments = previous.flatMap((log) => {
      const snapshot = log.valuationSnapshot as {
        segments?: Array<{ cycleStart: string; minutes: number }>;
      } | null;
      return snapshot?.segments ?? [];
    });
    const segments = allocateCommercialSegments({
      start,
      end,
      terms: current.terms,
      costRates,
      previous: priorSegments,
      valuationType,
      billable,
      manualCents:
        valuationType === ValuationType.MANUAL
          ? Math.round((dto.value ?? 0) * 100)
          : undefined,
    });
    const cents = segments.reduce((sum, part) => sum + part.amountCents, 0);
    const costCents = segments.some((part) => part.costCents === null)
      ? null
      : segments.reduce((sum, part) => sum + (part.costCents ?? 0), 0);
    if (cents > 2147483647 || (costCents !== null && costCents > 2147483647))
      throw new BadRequestException('Valor excede o limite permitido');
    const snapshot: Prisma.InputJsonObject = {
      version: 2,
      currency: 'BRL',
      timeConvention: 'UTC',
      allocation: 'REGISTRATION_ORDER',
      organizationId,
      organizationName: ticket.commercialOrganization?.name ?? '',
      serviceDeskId: ticket.serviceDeskId,
      valuationType,
      contractId: current.id,
      contractName: current.name,
      contractType: current.type,
      recordedById: user.id,
      performedById: authorId,
      ...(valuationType === ValuationType.BONUS
        ? { authorizedById: user.id, authorizedAt: new Date().toISOString() }
        : {}),
      includedMinutes: current.includedMinutes,
      segments: segments.map((part) => ({ ...part })),
    };
    return {
      value: cents / 100,
      valueCents: cents,
      costCents,
      contractId: current.id,
      valuationSnapshot: snapshot,
    };
  }

  async setCommercialOrganization(
    ticketId: string,
    organizationId: string,
    user: CurrentUserPayload,
  ) {
    if (!(await this.can('COMMERCIAL_ORGANIZATION', user)))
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

  private maskValue<
    T extends {
      value?: number | null;
      valueCents?: number | null;
      costCents?: number | null;
      valuationSnapshot?: unknown;
      bonusReason?: string | null;
    },
  >(log: T, canViewValues: boolean): T {
    const snapshot = log.valuationSnapshot as {
      timeConvention?: string;
    } | null;
    const timed =
      snapshot?.timeConvention === 'UTC'
        ? { ...log, timeConvention: 'UTC' }
        : log;
    if (canViewValues) return timed;
    return {
      ...timed,
      value: null,
      valueCents: null,
      costCents: null,
      bonusReason: null,
      valuationSnapshot: null,
    };
  }

  async findByTicket(ticketId: string, currentUser: CurrentUserPayload) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId, AND: [await this.ticketWhere(currentUser)] },
    });

    if (!ticket) {
      throw new NotFoundException(`Chamado com ID ${ticketId} não encontrado`);
    }

    if (!(await this.can('OPERATE', currentUser))) {
      throw new ForbiddenException(
        'Clientes não têm permissão para visualizar apontamentos de horas',
      );
    }

    const logs = await this.prisma.worklog.findMany({
      where: { ticketId, voidedAt: null },
      include: {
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
    return logs.map((log) => this.maskValue(log, canViewValues));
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
      !(await this.can('REMOVE_ANY', currentUser))
    ) {
      throw new ForbiddenException(
        'Você não tem permissão para remover o apontamento de outro usuário',
      );
    }

    const deleted = await this.prisma.$transaction(async (database) => {
      if (worklog.contractId) {
        await database.$queryRaw(
          Prisma.sql`SELECT id FROM "Contract" WHERE id = ${worklog.contractId} FOR UPDATE`,
        );
      }
      const current = await database.worklog.findUnique({
        where: { id: worklogId },
      });
      if (!current) throw new NotFoundException('Apontamento não encontrado');
      if (current.voidedAt) return current;
      const snapshot = current.valuationSnapshot as { version?: number } | null;
      if (snapshot?.version === 2) {
        return database.worklog.update({
          where: { id: worklogId },
          data: { voidedAt: new Date(), voidedBy: currentUser.id },
        });
      }
      return database.worklog.delete({ where: { id: worklogId } });
    });
    return this.maskValue(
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
