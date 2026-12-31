import { BadRequestException } from '@nestjs/common';
import { Prisma, Role, Ticket } from '@prisma/client';
import { technicalDueAt } from '../scheduling/technical-calendar';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketOperationContext } from './ticket-operation-context';

export type DeadlineChange = {
  origin: 'MANAGER' | 'TECHNICAL';
  previousDeadline: string | null;
};

interface TechnicalIndicators {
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
    const rows = await ctx.prisma.ticket.findMany({
      where: {
        id: { in: [...deadlines.keys()] },
        AND: [scope, { serviceDesk }],
      },
      select: projection,
    });
    for (const row of rows) {
      if (
        !deadlines.has(row.id) ||
        deadlines.get(row.id) !== row.resolveDeadline?.getTime()
      )
        continue;
      const change = deadlineChange(row);
      if (change) result.set(row.id, { deadlineChange: change });
    }
  } catch {
    ctx.logger.log(
      'Indicadores técnicos indisponíveis para a página de chamados.',
    );
  }
  return result;
}
