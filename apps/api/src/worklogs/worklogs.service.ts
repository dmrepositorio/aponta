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
import { TenantHelper } from '../core/security/tenant.helper';
import { TicketsService } from '../tickets/tickets.service';
import { PermissionsService } from '../permissions/permissions.service';
import { mayWorklog, WorklogCapability } from './worklog-access';
import {
  allocateCommercialSegments,
  isCompleteCommercialTerm,
} from './commercial-valuation';
import { evaluateWorklogWindow, WINDOW_LEAD_MS } from './agenda-window';
import { brasiliaHhMm, ClockPre, workedMs } from './pre-appointment-clock';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { ScopeAccess } from '../core/security/scope-access';
import { WorklogApprovalsService } from './worklog-approvals.service';
import {
  explainEntryBreak,
  explainSystemClosed,
  EntryBreak,
} from './worklog-approval';

const AUTHOR_SELECT = {
  select: { id: true, name: true, email: true },
} as const;

/** Os campos do relógio vêm do banco; o `??` cobre cronômetros anteriores ao T4 lidos antes da migração. */
function clockOf(pre: {
  beginning: Date;
  pausedAt?: Date | null;
  pausedMs?: number;
  limitMinutes?: number | null;
  windowEndsAt?: Date | null;
}): ClockPre {
  return {
    beginning: pre.beginning,
    pausedAt: pre.pausedAt ?? null,
    pausedMs: pre.pausedMs ?? 0,
    limitMinutes: pre.limitMinutes ?? null,
    windowEndsAt: pre.windowEndsAt ?? null,
  };
}

@Injectable()
export class WorklogsService {
  private readonly logger = new Logger(WorklogsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly commentsService: CommentsService,
    private readonly ticketsService: TicketsService,
    private readonly permissions: PermissionsService,
    private readonly flags: FeatureFlagsService,
    private readonly approvals: WorklogApprovalsService,
    @Optional() private readonly deskAccess?: DeskAccess,
    @Optional() private readonly scope?: ScopeAccess,
  ) {}

  /** #542: decisão por perfil (flag desligada) ou por permissão (ligada); ver worklog-access.ts. */
  private can(capability: WorklogCapability, user: { id: string; role: Role }) {
    return mayWorklog(capability, user, {
      permissionOnly: this.flags.isRbacPermissionOnly(),
      hasPermission: (userId, key) =>
        this.permissions.hasPermission(userId, key),
    });
  }

  /** Escopo de chamados: pelo ScopeAccess (flag ligada = permissoes) ou, sem ele, pelo perfil. */
  private ticketWhere(user: CurrentUserPayload) {
    return this.scope
      ? this.scope.ticketWhere(user)
      : TenantHelper.getTicketWhere(user);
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
      const { contracts } = await this.commercialContext(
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
          const found = await this.inspectWindow(
            database,
            authorId,
            ticketId,
            start,
          );
          if (found.decision.ok) {
            await this.lockAppointment(database, found.decision.appointmentId);
            const over = await this.limitBreak(
              database,
              found.decision.appointmentId,
              found.decision.limitMinutes,
              minutes,
            );
            if (over) {
              if (!approvalsOn) throw this.limitExceeded();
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
                await this.windowBreak(
                  database,
                  authorId,
                  ticketId,
                  start,
                  found,
                ),
              ),
            };
          } else {
            throw this.windowRefusal(found.decision.reason);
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
              await this.lockAppointment(database, pre.appointmentId);
              if (approvalsOn && pre.lockedReason) {
                // O sistema encerrou o cronômetro: o início e o fim ficam como estão e a conversão depende de liberação.
                approval = {
                  type: 'CRONOMETRO_ENCERRADO',
                  reason: explainSystemClosed(pre.lockedReason, {
                    limitMinutes: pre.limitMinutes ?? null,
                  }),
                };
              } else {
                const over = await this.limitBreak(
                  database,
                  pre.appointmentId,
                  pre.limitMinutes ?? null,
                  minutes,
                );
                if (over) {
                  if (!approvalsOn) throw this.limitExceeded();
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
    const { ticket, organizationId, contracts } = await this.commercialContext(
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
      !this.contractCovers(
        current,
        organizationId,
        ticket.serviceDeskId,
        start,
        end,
      )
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

  private contractCovers(
    contract: Prisma.ContractGetPayload<{
      include: {
        terms: true;
        lifecycleEvents: true;
        serviceDesks: { select: { id: true } };
      };
    }>,
    organizationId: string,
    deskId: string,
    start: Date,
    end: Date,
  ) {
    if (
      !contract.approved ||
      !contract.active ||
      contract.organizationId !== organizationId ||
      !contract.startsAt ||
      contract.startsAt > start ||
      (contract.endsAt && contract.endsAt < end) ||
      !contract.serviceDesks.some((desk) => desk.id === deskId)
    )
      return false;
    const terms = contract.terms
      .filter((term) => term.effectiveFrom < end)
      .sort((a, b) => a.effectiveFrom.getTime() - b.effectiveFrom.getTime());
    const atStart = terms.filter((term) => term.effectiveFrom <= start).at(-1);
    if (!atStart) return false;
    const states = contract.lifecycleEvents.filter(
      (event) => event.effectiveFrom < end,
    );
    const firstState = states
      .filter((event) => event.effectiveFrom <= start)
      .at(-1);
    if (
      !firstState ||
      ![
        firstState,
        ...states.filter((event) => event.effectiveFrom > start),
      ].every(
        (event) =>
          event.active &&
          event.approved &&
          !!event.startsAt &&
          event.startsAt <= start &&
          (!event.endsAt || event.endsAt >= end),
      )
    )
      return false;
    return [
      atStart,
      ...terms.filter((term) => term.effectiveFrom > start),
    ].every(
      (term) =>
        isCompleteCommercialTerm(term) &&
        Array.isArray(term.serviceDeskIds) &&
        term.serviceDeskIds.includes(deskId),
    );
  }

  private async commercialContext(
    database: Prisma.TransactionClient,
    ticketId: string,
    user: CurrentUserPayload,
    start: Date,
    end: Date,
    contractId?: string,
  ) {
    await database.$queryRaw(
      Prisma.sql`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR UPDATE`,
    );
    const ticket = await database.ticket.findUnique({
      where: { id: ticketId, AND: [await this.ticketWhere(user)] },
      include: {
        commercialOrganization: { select: { id: true, name: true } },
        serviceDesk: {
          select: {
            listedGroupsOnly: true,
            agents: { select: { id: true } },
            agentGroups: { select: { members: { select: { id: true } } } },
          },
        },
      },
    });
    if (!ticket) throw new NotFoundException('Chamado não encontrado');
    if (!(await this.can('OPERATE', user)))
      throw new ForbiddenException('Acesso negado');
    assertListedAgentMayMutate({
      desk: ticket.serviceDesk,
      user,
      actor: await this.deskAccess?.resolve(user),
    });
    const organizationId = ticket.commercialOrganizationId;
    if (!organizationId)
      throw new BadRequestException(
        'Chamado sem empresa comercial; solicite regularização ao administrador',
      );
    await database.$queryRaw(
      Prisma.sql`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
    );
    const desk = await database.serviceDesk.findFirst({
      where: {
        id: ticket.serviceDeskId,
        active: true,
        organizations: { some: { id: organizationId } },
      },
      select: { id: true },
    });
    if (!desk)
      throw new BadRequestException(
        'A empresa comercial não está vinculada a esta mesa ativa; regularize o relacionamento',
      );
    const candidates = await database.contract.findMany({
      where: {
        organizationId,
        active: true,
        approved: true,
        ...(contractId ? { id: contractId } : {}),
        serviceDesks: { some: { id: ticket.serviceDeskId } },
      },
      include: {
        terms: true,
        lifecycleEvents: {
          orderBy: [{ effectiveFrom: 'asc' }, { createdAt: 'asc' }],
        },
        serviceDesks: { select: { id: true } },
      },
      orderBy: { id: 'asc' },
    });
    const contracts = candidates.filter((contract) =>
      this.contractCovers(
        contract,
        organizationId,
        ticket.serviceDeskId,
        start,
        end,
      ),
    );
    return { ticket, organizationId, contracts };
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

  private async assertTicketForPreAppointments(
    ticketId: string,
    currentUser: CurrentUserPayload,
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId, AND: [await this.ticketWhere(currentUser)] },
      include: {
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
        'Clientes não têm permissão para pré-apontamentos',
      );
    }

    if (ticket.serviceDesk) {
      assertListedAgentMayMutate({
        desk: ticket.serviceDesk,
        user: currentUser,
        actor: await this.deskAccess?.resolve(currentUser),
      });
    }

    return ticket;
  }

  /** DMTE-462 T2: agendas do autor perto do instante e a decisão da janela (agenda que vale, ausência ou sem agenda). */
  private async inspectWindow(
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

  private windowRefusal(reason: 'NO_AGENDA' | 'ABSENCE') {
    return new ForbiddenException(
      reason === 'ABSENCE'
        ? 'Ausência ou férias neste período: não é possível apontar'
        : 'Sem agenda deste ticket neste horário. Peça ao gerente para agendar ou liberar o apontamento',
    );
  }

  /** DMTE-462 T2: recusa sem agenda ou em ausência/férias; usada pelo PLAY, que nunca vira liberação. */
  private async windowFor(
    db: Pick<Prisma.TransactionClient, 'appointment'>,
    userId: string,
    ticketId: string,
    at: Date,
  ) {
    const { decision } = await this.inspectWindow(db, userId, ticketId, at);
    if (!decision.ok) throw this.windowRefusal(decision.reason);
    return decision;
  }

  /** DMTE-462 T5: o que quebrou a janela, para o texto de quem libera (período de ausência ou a agenda mais próxima). */
  private async windowBreak(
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
  private async lockAppointment(
    db: Prisma.TransactionClient,
    appointmentId: string,
  ) {
    await db.$queryRaw(
      Prisma.sql`SELECT id FROM "Appointment" WHERE id = ${appointmentId} FOR UPDATE`,
    );
  }

  /** Soma por agenda não passa do limite; `null` = sem limite (compromisso que ignora a regra). Devolve o excesso, se houver. */
  private async limitBreak(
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

  private limitExceeded() {
    return new BadRequestException('Limite de horas da agenda excedido');
  }

  private async assertWithinLimit(
    db: Pick<Prisma.TransactionClient, 'worklog'>,
    appointmentId: string,
    limitMinutes: number | null,
    minutes: number,
  ) {
    if (await this.limitBreak(db, appointmentId, limitMinutes, minutes))
      throw this.limitExceeded();
  }

  async createPreAppointment(
    ticketId: string,
    dto: CreatePreAppointmentDto,
    currentUser: CurrentUserPayload,
  ) {
    await this.assertTicketForPreAppointments(ticketId, currentUser);

    // DMTE-462: sem a permissão o início é o relógio do servidor, nunca o enviado pelo navegador.
    const canEditStart = await this.permissions.canEditWorklogStartTime(
      currentUser.id,
    );
    const beginning =
      canEditStart && dto.beginning ? new Date(dto.beginning) : new Date();
    if (isNaN(beginning.getTime())) {
      throw new BadRequestException('Horário de início inválido');
    }

    const initTime = (canEditStart && dto.initTime) || brasiliaHhMm(beginning);

    return this.prisma.$transaction(async (database) => {
      const { ticket: context, contracts } = await this.commercialContext(
        database,
        ticketId,
        currentUser,
        beginning,
        new Date(beginning.getTime() + 60000),
        dto.contractId,
      );
      if (contracts.length !== 1)
        throw new BadRequestException(
          contracts.length
            ? 'Selecione o contrato para o cronômetro'
            : 'Nenhum contrato aprovado e vigente cobre esta empresa e mesa',
        );
      await database.$queryRaw(
        Prisma.sql`SELECT id FROM "Contract" WHERE id = ${contracts[0].id} FOR UPDATE`,
      );
      const current = await database.contract.findUniqueOrThrow({
        where: { id: contracts[0].id },
        include: {
          terms: true,
          lifecycleEvents: {
            orderBy: [{ effectiveFrom: 'asc' }, { createdAt: 'asc' }],
          },
          serviceDesks: { select: { id: true } },
        },
      });
      if (
        !context.commercialOrganizationId ||
        !this.contractCovers(
          current,
          context.commercialOrganizationId,
          context.serviceDeskId,
          beginning,
          new Date(beginning.getTime() + 60000),
        )
      )
        throw new BadRequestException('Contrato não está mais elegível');
      // DMTE-462 T2: sem a permissão, o PLAY exige agenda livre e congela agenda e limite no cronômetro.
      let frozen:
        | {
            appointmentId: string;
            limitMinutes: number | null;
            windowEndsAt?: Date;
          }
        | undefined;
      if (!canEditStart) {
        const window = await this.windowFor(
          database,
          currentUser.id,
          ticketId,
          beginning,
        );
        await this.lockAppointment(database, window.appointmentId);
        if (
          await database.preAppointment.findFirst({
            where: {
              authorId: currentUser.id,
              appointmentId: window.appointmentId,
              ending: null,
            },
            select: { id: true },
          })
        ) {
          throw new BadRequestException(
            'Já há um cronômetro aberto nesta agenda',
          );
        }
        await this.assertWithinLimit(
          database,
          window.appointmentId,
          window.limitMinutes,
          1,
        );
        frozen = {
          appointmentId: window.appointmentId,
          limitMinutes: window.limitMinutes,
          windowEndsAt: window.windowEndsAt,
        };
      }
      return database.preAppointment.create({
        data: {
          ticketId,
          authorId: currentUser.id,
          beginning,
          initTime,
          contractId: current.id,
          ...frozen,
        },
        include: { author: AUTHOR_SELECT },
      });
    });
  }

  async findPreAppointments(ticketId: string, currentUser: CurrentUserPayload) {
    await this.assertTicketForPreAppointments(ticketId, currentUser);

    return this.prisma.preAppointment.findMany({
      where: { ticketId },
      include: { author: AUTHOR_SELECT },
      orderBy: { createdAt: 'desc' },
    });
  }

  async stopPreAppointment(
    ticketId: string,
    preAppointmentId: string,
    dto: StopPreAppointmentDto,
    currentUser: CurrentUserPayload,
  ) {
    await this.assertTicketForPreAppointments(ticketId, currentUser);
    const pre = await this.prisma.preAppointment.findUnique({
      where: { id: preAppointmentId },
    });

    if (!pre || pre.ticketId !== ticketId) {
      throw new NotFoundException(
        `Pré-apontamento ${preAppointmentId} não encontrado no chamado`,
      );
    }

    if (
      pre.authorId !== currentUser.id &&
      !(await this.can('MANAGE_PRE', currentUser))
    ) {
      throw new ForbiddenException(
        'Você não tem permissão para encerrar o pré-apontamento de outro usuário',
      );
    }

    if (pre.ending)
      throw new BadRequestException('Este cronômetro já foi encerrado');

    const canEditStart = await this.permissions.canEditWorklogStartTime(
      currentUser.id,
    );
    // DMTE-462 T4: sem a permissão, o fim é início + tempo trabalhado (sem as pausas); parado em pausa, vale o instante da pausa.
    const now = new Date();
    const ending =
      canEditStart && dto.ending
        ? new Date(dto.ending)
        : new Date(pre.beginning.getTime() + workedMs(clockOf(pre), now));
    if (isNaN(ending.getTime())) {
      throw new BadRequestException('Horário de término inválido');
    }

    if (ending <= pre.beginning) {
      throw new BadRequestException(
        'O horário de término deve ser posterior ao início',
      );
    }

    const endTime = (canEditStart && dto.endTime) || brasiliaHhMm(ending);

    return this.prisma.preAppointment.update({
      where: { id: preAppointmentId },
      data: {
        ending,
        endTime,
        ...(pre.pausedAt ? { pausedAt: null } : {}),
        // Parar depois do fim da janela da agenda também trava: só muda com aprovação (T5).
        ...(!canEditStart && pre.windowEndsAt && now > pre.windowEndsAt
          ? { lockedReason: 'WINDOW_CLOSED' as const }
          : {}),
      },
      include: { author: AUTHOR_SELECT },
    });
  }

  /** Cronômetro do próprio autor (ou ADMIN), ainda aberto; base de pausar e retomar. */
  private async openPreAppointmentOf(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    await this.assertTicketForPreAppointments(ticketId, currentUser);
    const pre = await this.prisma.preAppointment.findUnique({
      where: { id: preAppointmentId },
    });
    if (!pre || pre.ticketId !== ticketId) {
      throw new NotFoundException(
        `Pré-apontamento ${preAppointmentId} não encontrado no chamado`,
      );
    }
    if (
      pre.authorId !== currentUser.id &&
      !(await this.can('MANAGE_PRE', currentUser))
    ) {
      throw new ForbiddenException(
        'Você não tem permissão para alterar o pré-apontamento de outro usuário',
      );
    }
    if (pre.ending)
      throw new BadRequestException('Este cronômetro já foi encerrado');
    return pre;
  }

  /** DMTE-462 T4: a pausa fica gravada no servidor; o tempo parado não conta como trabalhado. */
  async pausePreAppointment(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    const pre = await this.openPreAppointmentOf(
      ticketId,
      preAppointmentId,
      currentUser,
    );
    if (pre.pausedAt)
      throw new BadRequestException('Este cronômetro já está pausado');
    return this.prisma.preAppointment.update({
      where: { id: preAppointmentId, ending: null },
      data: { pausedAt: new Date() },
      include: { author: AUTHOR_SELECT },
    });
  }

  async resumePreAppointment(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    const pre = await this.openPreAppointmentOf(
      ticketId,
      preAppointmentId,
      currentUser,
    );
    if (!pre.pausedAt)
      throw new BadRequestException('Este cronômetro não está pausado');
    const now = new Date();
    if (pre.windowEndsAt && now > pre.windowEndsAt) {
      throw new ForbiddenException(
        'A janela da agenda já fechou: este cronômetro só muda com aprovação',
      );
    }
    return this.prisma.preAppointment.update({
      where: { id: preAppointmentId, ending: null },
      data: {
        pausedAt: null,
        pausedMs: pre.pausedMs + (now.getTime() - pre.pausedAt.getTime()),
      },
      include: { author: AUTHOR_SELECT },
    });
  }

  async deletePreAppointment(
    ticketId: string,
    preAppointmentId: string,
    currentUser: CurrentUserPayload,
  ) {
    await this.assertTicketForPreAppointments(ticketId, currentUser);
    const pre = await this.prisma.preAppointment.findUnique({
      where: { id: preAppointmentId },
    });

    if (!pre || pre.ticketId !== ticketId) {
      throw new NotFoundException(
        `Pré-apontamento ${preAppointmentId} não encontrado no chamado`,
      );
    }

    if (
      pre.authorId !== currentUser.id &&
      !(await this.can('MANAGE_PRE', currentUser))
    ) {
      throw new ForbiddenException(
        'Você não tem permissão para remover o pré-apontamento de outro usuário',
      );
    }

    // DMTE-462 T4: o que o sistema encerrou fica travado: só quem edita a hora inicial o remove (os demais, com aprovação no T5).
    if (
      pre.lockedReason &&
      !(await this.permissions.canEditWorklogStartTime(currentUser.id))
    ) {
      throw new ForbiddenException(
        'Este cronômetro foi encerrado pelo sistema e só muda com aprovação',
      );
    }

    return this.prisma.preAppointment.delete({
      where: { id: preAppointmentId },
    });
  }
}
