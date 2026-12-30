import { needsLateRelease } from './technical-delay';
import { startTechnicalDeadline } from './technical-deadline';
import { requireTechnicalEstimate } from './estimate-enforcement';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceType, Prisma, ValuationType } from '@prisma/client';
import { CreateWorklogDto } from './dto/create-worklog.dto';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { explainEntryBreak, explainSystemClosed } from './worklog-approval';
import {
  worklogCan,
  WorklogOperationContext,
  worklogTicketWhere,
} from './worklog-operation-context';
import {
  inspectWindow,
  limitBreak,
  limitExceeded,
  lockAppointment,
  windowBreak,
  windowRefusal,
} from './worklog-agenda-limit';
import { computeValuation } from './worklog-valuation';
import { maskValue } from './worklog-value-mask';
import { linkWorklogAttachments } from './worklog-attachments';

// Lançamento de apontamento (#625: saiu do WorklogsService sem mudar o texto; o service só delega).

export async function createWorklog(
  ctx: WorklogOperationContext,
  ticketId: string,
  dto: CreateWorklogDto,
  currentUser: CurrentUserPayload,
) {
  const received = new Date();
  const ticket = await ctx.prisma.ticket.findUnique({
    where: { id: ticketId, AND: [await worklogTicketWhere(ctx, currentUser)] },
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

  if (!(await worklogCan(ctx, 'OPERATE', currentUser))) {
    throw new ForbiddenException(
      'Clientes não têm permissão para registrar apontamentos',
    );
  }

  if (ticket.serviceDesk) {
    assertListedAgentMayMutate({
      desk: ticket.serviceDesk,
      user: currentUser,
      actor: await ctx.deskAccess?.resolve(currentUser),
    });
  }

  await requireTechnicalEstimate(ctx, ticketId);
  const technical = ctx.flags.isEnabled('technical-estimates');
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

  if (await worklogCan(ctx, 'ON_BEHALF', currentUser)) {
    if (dto.authorId) {
      const targetUser = await ctx.prisma.user.findUnique({
        where: { id: dto.authorId },
      });
      if (!targetUser) {
        throw new NotFoundException(`Usuário ${dto.authorId} não encontrado`);
      }
      if (!(await worklogCan(ctx, 'OPERATE', targetUser))) {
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
    !(await worklogCan(ctx, 'GUARANTEE', currentUser))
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
    !(await worklogCan(ctx, 'BONUS', currentUser))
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
    (!(await worklogCan(ctx, 'MANUAL_VALUE', currentUser)) ||
      !(await ctx.permissions.canViewTicketValues(currentUser.id)))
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
    throw new BadRequestException('Informe um valor manual válido e faturável');
  }
  // DMTE-462: sem a permissão, o cronômetro só converte com os horários dele e o manual precisa de uma agenda.
  const canEditStart = await ctx.permissions.canEditWorklogStartTime(
    currentUser.id,
  );
  // DMTE-462 T5: com a flag ligada, o que quebra a regra vira pendente de liberação em vez de recusa.
  const approvalsOn = ctx.flags.isEnabled('liberacoes-apontamento');
  let approval: {
    type: 'LANCAMENTO' | 'CRONOMETRO_ENCERRADO';
    reason: string;
  } | null = null;
  let appointmentId: string | null = null;
  const afterCommit: Array<() => void> = [];
  const worklog = await ctx.prisma.$transaction(
    async (database) => {
      if (!canEditStart && !dto.preAppointmentId) {
        const found = await inspectWindow(database, authorId, ticketId, start);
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
      const valuation = await computeValuation(
        ctx,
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
      if (
        technical &&
        !dto.preAppointmentId &&
        (await needsLateRelease(database, ticketId, authorId, received))
      ) {
        const delay =
          'Primeiro lançamento recebido pelo menos 8 horas úteis após o fim da agenda.';
        approval = {
          type: 'LANCAMENTO',
          reason: approval ? approval.reason + ' ' + delay : delay,
        };
      }
      const worklogFields: Prisma.WorklogUncheckedCreateInput = {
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
        data: worklogFields,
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

      if (technical) await startTechnicalDeadline(database, saved);

      if (dto.nextStageId) {
        await ctx.ticketsService
          .withTransaction(database, afterCommit)
          .changeStage(ticketId, dto.nextStageId, currentUser);
      }

      const reply = dto.sendAsReply
        ? await ctx.commentsService
            .withTransaction(database, afterCommit)
            .create(
              ticketId,
              { content: description, isInternal: false },
              currentUser,
            )
        : null;

      await linkWorklogAttachments(database, {
        ids: dto.attachmentIds,
        ticketId,
        uploaderId: currentUser.id,
        worklogId: saved.id,
        commentId: reply?.id,
      });

      return saved;
    },
    { timeout: 15000 },
  );
  afterCommit.forEach((effect) => {
    try {
      effect();
    } catch {
      ctx.logger.error('Falha ao publicar evento de apontamento já salvo');
    }
  });
  if (approval) {
    // Já gravado: o aviso não pode desfazer nem atrasar o apontamento (o serviço registra a falha).
    void ctx.approvals
      .notifyPending(worklog)
      .catch(() => ctx.logger.error('Falha ao avisar a liberação pendente'));
  }
  return maskValue(
    worklog,
    await ctx.permissions.canViewTicketValues(currentUser.id),
  );
}
