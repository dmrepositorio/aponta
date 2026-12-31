import { estimateConsumption } from '../worklogs/estimate-consumption';
import { BadRequestException } from '@nestjs/common';
import { Prisma, Role, Ticket } from '@prisma/client';
import { technicalDueAt } from '../scheduling/technical-calendar';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketOperationContext } from './ticket-operation-context';

export type DeadlineChange = {
  origin: 'MANAGER' | 'TECHNICAL';
  previousDeadline: string | null;
};

export interface TechnicalIndicators {
  effort:
    | ({ minutes: number | null } & ReturnType<typeof estimateConsumption>)
    | null;
  deadlineChange?: DeadlineChange;
}

// O guard do detalhe exige CREATE_EDIT_WORKLOGS. ADMIN só tem bypass no modo legado.
async function technicalAccess(
  ctx: TicketOperationContext,
  user: CurrentUserPayload,
) {
  if (
    !ctx.flags?.isEnabled('technical-estimates') ||
    !ctx.scope ||
    !ctx.deskAccess
  )
    return;
  const legacyAdmin =
    user.role === Role.ADMIN && !ctx.flags.isRbacPermissionOnly();
  if (
    !legacyAdmin &&
    !(await ctx.permissions?.hasPermission(user.id, 'CREATE_EDIT_WORKLOGS'))
  )
    return;
  const actor = await ctx.deskAccess.resolve(user);
  if (actor.scope !== 'ALL' && actor.scope !== 'ASSIGNED') return;
  const desk = await ctx.scope.serviceDeskWhere(user);
  if (actor.scope === 'ALL') return desk;
  // Equivalente em lote de assertListedAgentMayMutate, inclusive para acesso entre mesas.
  return {
    AND: [
      desk,
      {
        OR: [
          { listedGroupsOnly: false },
          { agents: { some: { id: user.id } } },
          { agentGroups: { some: { members: { some: { id: user.id } } } } },
        ],
      },
    ],
  } satisfies Prisma.ServiceDeskWhereInput;
}

const projection = {
  id: true,
  resolveDeadline: true,
  serviceDesk: {
    select: {
      businessHours: {
        select: { weekday: true, startTime: true, endTime: true },
      },
      holidays: { select: { date: true } },
    },
  },
  technicalEstimate: {
    select: {
      minutes: true,
      startedAt: true,
      history: {
        where: { previousMinutes: { not: null } },
        select: { previousDeadline: true, resolveDeadline: true },
        orderBy: { id: 'desc' },
      },
    },
  },
} satisfies Prisma.TicketSelect;
type TechnicalRow = Prisma.TicketGetPayload<{ select: typeof projection }>;

function deadlineChange({
  technicalEstimate: estimate,
  resolveDeadline,
  serviceDesk,
}: TechnicalRow): DeadlineChange | undefined {
  if (!estimate?.startedAt || !resolveDeadline) return;
  const revision = estimate.history.find(
    (entry) =>
      entry.previousDeadline?.getTime() !== entry.resolveDeadline?.getTime(),
  );
  if (revision) {
    if (
      !revision.previousDeadline ||
      revision.resolveDeadline?.getTime() !== resolveDeadline.getTime()
    )
      return;
    return {
      origin: 'MANAGER',
      previousDeadline: revision.previousDeadline.toISOString(),
    };
  }
  // O prazo capturado ao criar a previsão não comprova o prazo anterior ao primeiro apontamento.
  try {
    const expected = technicalDueAt(
      estimate.startedAt,
      estimate.minutes,
      serviceDesk.businessHours,
      serviceDesk.holidays,
    );
    if (expected.getTime() === resolveDeadline.getTime())
      return { origin: 'TECHNICAL', previousDeadline: null };
  } catch (error) {
    // Uma mesa sem expediente válido não invalida os outros chamados da página.
    if (!(error instanceof BadRequestException)) throw error;
  }
  return undefined;
}

async function workByTicket(
  ctx: TicketOperationContext,
  ticketIds: string[],
  access: Prisma.TicketWhereInput[],
) {
  try {
    const groups = await ctx.prisma.worklog.groupBy({
      by: ['ticketId', 'approvalStatus'],
      where: {
        ticketId: { in: ticketIds },
        voidedAt: null,
        ticket: { AND: access },
      },
      _sum: { minutes: true },
    });
    const grouped = new Map<string, typeof groups>();
    for (const entry of groups) {
      const rows = grouped.get(entry.ticketId) ?? [];
      rows.push(entry);
      grouped.set(entry.ticketId, rows);
    }
    return grouped;
  } catch {
    ctx.logger.log('Consumo de horas indisponível para a página de chamados.');
    return null;
  }
}

export async function technicalIndicators(
  ctx: TicketOperationContext,
  active: Ticket[],
  user: CurrentUserPayload,
  scope: Prisma.TicketWhereInput,
) {
  const result = new Map<string, TechnicalIndicators>();
  if (!active.length) return result;
  try {
    const serviceDesk = await technicalAccess(ctx, user);
    if (!serviceDesk) return result;
    const deadlines = new Map(
      active.map((ticket) => [ticket.id, ticket.resolveDeadline?.getTime()]),
    );
    const access = [scope, { serviceDesk }];
    const rows = await ctx.prisma.ticket.findMany({
      where: {
        id: { in: [...deadlines.keys()] },
        AND: access,
      },
      select: projection,
    });
    const visible = rows.filter(
      (row) =>
        deadlines.has(row.id) &&
        deadlines.get(row.id) === row.resolveDeadline?.getTime(),
    );
    if (!visible.length) return result;
    const work = await workByTicket(
      ctx,
      visible.map((row) => row.id),
      access,
    );
    for (const row of visible) {
      const change = deadlineChange(row);
      const effort = work
        ? {
            minutes: row.technicalEstimate?.minutes ?? null,
            ...estimateConsumption(work.get(row.id) ?? []),
          }
        : null;
      result.set(row.id, { effort, ...(change && { deadlineChange: change }) });
    }
  } catch {
    ctx.logger.log(
      'Indicadores técnicos indisponíveis para a página de chamados.',
    );
  }
  return result;
}
