import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { isCompleteCommercialTerm } from './commercial-valuation';
import {
  worklogCan,
  WorklogOperationContext,
  worklogTicketWhere,
} from './worklog-operation-context';

// Empresa comercial, mesa e contratos que cobrem o período do apontamento (#623: saiu do
// WorklogsService sem mudar o texto). Usado pelo lançamento e pelo PLAY do cronômetro.

export function contractCovers(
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
  return [atStart, ...terms.filter((term) => term.effectiveFrom > start)].every(
    (term) =>
      isCompleteCommercialTerm(term) &&
      Array.isArray(term.serviceDeskIds) &&
      term.serviceDeskIds.includes(deskId),
  );
}

export async function commercialContext(
  ctx: WorklogOperationContext,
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
    where: { id: ticketId, AND: [await worklogTicketWhere(ctx, user)] },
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
  if (!(await worklogCan(ctx, 'OPERATE', user)))
    throw new ForbiddenException('Acesso negado');
  assertListedAgentMayMutate({
    desk: ticket.serviceDesk,
    user,
    actor: await ctx.deskAccess?.resolve(user),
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
    contractCovers(contract, organizationId, ticket.serviceDeskId, start, end),
  );
  return { ticket, organizationId, contracts };
}
