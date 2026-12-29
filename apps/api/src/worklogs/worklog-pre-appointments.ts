import { cancelTimer } from './technical-cancellation';
import { startTechnicalDeadline } from './technical-deadline';
import { requireTechnicalEstimate } from './estimate-enforcement';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreatePreAppointmentDto } from './dto/create-pre-appointment.dto';
import { StopPreAppointmentDto } from './dto/stop-pre-appointment.dto';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { brasiliaHhMm, ClockPre, workedMs } from './pre-appointment-clock';
import {
  commercialContext,
  contractCovers,
} from './worklog-commercial-context';
import {
  assertWithinLimit,
  lockAppointment,
  windowFor,
} from './worklog-agenda-limit';
import {
  AUTHOR_SELECT,
  worklogCan,
  WorklogOperationContext,
  worklogTicketWhere,
} from './worklog-operation-context';

// Pré-apontamentos (cronômetro): PLAY, pausa, retomada, parada e exclusão (#623: saíram do
// WorklogsService sem mudar o texto; o service só delega).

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

async function assertTicketForPreAppointments(
  ctx: WorklogOperationContext,
  ticketId: string,
  currentUser: CurrentUserPayload,
) {
  const ticket = await ctx.prisma.ticket.findUnique({
    where: { id: ticketId, AND: [await worklogTicketWhere(ctx, currentUser)] },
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

  if (!(await worklogCan(ctx, 'OPERATE', currentUser))) {
    throw new ForbiddenException(
      'Clientes não têm permissão para pré-apontamentos',
    );
  }

  if (ticket.serviceDesk) {
    assertListedAgentMayMutate({
      desk: ticket.serviceDesk,
      user: currentUser,
      actor: await ctx.deskAccess?.resolve(currentUser),
    });
  }

  return ticket;
}

export async function createPreAppointment(
  ctx: WorklogOperationContext,
  ticketId: string,
  dto: CreatePreAppointmentDto,
  currentUser: CurrentUserPayload,
) {
  await assertTicketForPreAppointments(ctx, ticketId, currentUser);

  await requireTechnicalEstimate(ctx, ticketId);
  // DMTE-462: sem a permissão o início é o relógio do servidor, nunca o enviado pelo navegador.
  const canEditStart = await ctx.permissions.canEditWorklogStartTime(
    currentUser.id,
  );
  const beginning =
    canEditStart && dto.beginning ? new Date(dto.beginning) : new Date();
  if (isNaN(beginning.getTime())) {
    throw new BadRequestException('Horário de início inválido');
  }

  const initTime = (canEditStart && dto.initTime) || brasiliaHhMm(beginning);

  return ctx.prisma.$transaction(async (database) => {
    const { ticket: context, contracts } = await commercialContext(
      ctx,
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
      !contractCovers(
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
      const window = await windowFor(
        database,
        currentUser.id,
        ticketId,
        beginning,
      );
      await lockAppointment(database, window.appointmentId);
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
      await assertWithinLimit(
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
    const saved = await database.preAppointment.create({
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
    if (ctx.flags.isEnabled('technical-estimates'))
      await startTechnicalDeadline(database, {
        ticketId,
        authorId: currentUser.id,
        startTime: beginning,
        appointmentId: frozen?.appointmentId,
      });
    return saved;
  });
}

export async function findPreAppointments(
  ctx: WorklogOperationContext,
  ticketId: string,
  currentUser: CurrentUserPayload,
) {
  await assertTicketForPreAppointments(ctx, ticketId, currentUser);

  return ctx.prisma.preAppointment.findMany({
    where: { ticketId },
    include: { author: AUTHOR_SELECT },
    orderBy: { createdAt: 'desc' },
  });
}

export async function stopPreAppointment(
  ctx: WorklogOperationContext,
  ticketId: string,
  preAppointmentId: string,
  dto: StopPreAppointmentDto,
  currentUser: CurrentUserPayload,
) {
  await assertTicketForPreAppointments(ctx, ticketId, currentUser);
  const pre = await ctx.prisma.preAppointment.findUnique({
    where: { id: preAppointmentId },
  });

  if (!pre || pre.ticketId !== ticketId) {
    throw new NotFoundException(
      `Pré-apontamento ${preAppointmentId} não encontrado no chamado`,
    );
  }

  if (
    pre.authorId !== currentUser.id &&
    !(await worklogCan(ctx, 'MANAGE_PRE', currentUser))
  ) {
    throw new ForbiddenException(
      'Você não tem permissão para encerrar o pré-apontamento de outro usuário',
    );
  }

  if (pre.ending)
    throw new BadRequestException('Este cronômetro já foi encerrado');

  const canEditStart = await ctx.permissions.canEditWorklogStartTime(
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

  return ctx.prisma.preAppointment.update({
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
async function openPreAppointmentOf(
  ctx: WorklogOperationContext,
  ticketId: string,
  preAppointmentId: string,
  currentUser: CurrentUserPayload,
) {
  await assertTicketForPreAppointments(ctx, ticketId, currentUser);
  const pre = await ctx.prisma.preAppointment.findUnique({
    where: { id: preAppointmentId },
  });
  if (!pre || pre.ticketId !== ticketId) {
    throw new NotFoundException(
      `Pré-apontamento ${preAppointmentId} não encontrado no chamado`,
    );
  }
  if (
    pre.authorId !== currentUser.id &&
    !(await worklogCan(ctx, 'MANAGE_PRE', currentUser))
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
export async function pausePreAppointment(
  ctx: WorklogOperationContext,
  ticketId: string,
  preAppointmentId: string,
  currentUser: CurrentUserPayload,
) {
  const pre = await openPreAppointmentOf(
    ctx,
    ticketId,
    preAppointmentId,
    currentUser,
  );
  if (pre.pausedAt)
    throw new BadRequestException('Este cronômetro já está pausado');
  return ctx.prisma.preAppointment.update({
    where: { id: preAppointmentId, ending: null },
    data: { pausedAt: new Date() },
    include: { author: AUTHOR_SELECT },
  });
}

export async function resumePreAppointment(
  ctx: WorklogOperationContext,
  ticketId: string,
  preAppointmentId: string,
  currentUser: CurrentUserPayload,
) {
  const pre = await openPreAppointmentOf(
    ctx,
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
  return ctx.prisma.preAppointment.update({
    where: { id: preAppointmentId, ending: null },
    data: {
      pausedAt: null,
      pausedMs: pre.pausedMs + (now.getTime() - pre.pausedAt.getTime()),
    },
    include: { author: AUTHOR_SELECT },
  });
}

export async function deletePreAppointment(
  ctx: WorklogOperationContext,
  ticketId: string,
  preAppointmentId: string,
  currentUser: CurrentUserPayload,
) {
  await assertTicketForPreAppointments(ctx, ticketId, currentUser);
  const pre = await ctx.prisma.preAppointment.findUnique({
    where: { id: preAppointmentId },
  });

  if (!pre || pre.ticketId !== ticketId) {
    throw new NotFoundException(
      `Pré-apontamento ${preAppointmentId} não encontrado no chamado`,
    );
  }

  if (
    pre.authorId !== currentUser.id &&
    !(await worklogCan(ctx, 'MANAGE_PRE', currentUser))
  ) {
    throw new ForbiddenException(
      'Você não tem permissão para remover o pré-apontamento de outro usuário',
    );
  }

  if (ctx.flags.isEnabled('technical-estimates'))
    return cancelTimer(ctx, pre, currentUser.id);

  // DMTE-462 T4: o que o sistema encerrou fica travado: só quem edita a hora inicial o remove (os demais, com aprovação no T5).
  if (
    pre.lockedReason &&
    !(await ctx.permissions.canEditWorklogStartTime(currentUser.id))
  ) {
    throw new ForbiddenException(
      'Este cronômetro foi encerrado pelo sistema e só muda com aprovação',
    );
  }

  return ctx.prisma.preAppointment.delete({
    where: { id: preAppointmentId },
  });
}
