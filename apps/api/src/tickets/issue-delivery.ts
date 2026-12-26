import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CurrentUserPayload } from './decorators/current-user.decorator';
import type { PermissionsService } from '../permissions/permissions.service';
import {
  resolveTechnicalRepositories,
  technicalRepositoryName,
} from './technical-repository';

const clientFields = { id: true, acronym: true } as const;
export async function issueContext(
  db: Prisma.TransactionClient,
  ticketId: string,
  owner: string | null,
  repositories: string[] | null,
) {
  const ticket = await db.ticket.findUnique({
    where: { id: ticketId },
    select: {
      serviceDeskId: true,
      commercialOrganization: { select: clientFields },
      requester: { select: { organization: { select: clientFields } } },
      technicalDeliveries: {
        select: {
          id: true,
          organizationId: true,
          typeName: true,
          typeId: true,
          repositoryName: true,
          specialty: true,
          githubOwner: true,
          githubRepository: true,
          type: { select: { active: true, prefix: true, aliases: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!ticket) throw new NotFoundException();
  const customer =
    ticket.commercialOrganization ?? ticket.requester.organization;
  const destinations = ticket.technicalDeliveries.flatMap((row) => {
    const { githubOwner, githubRepository, type, specialty } = row;
    if (
      !owner ||
      !customer?.acronym ||
      row.organizationId !== customer.id ||
      !type.active ||
      githubOwner !== owner ||
      !githubRepository ||
      technicalRepositoryName(
        type.prefix,
        customer.acronym,
        specialty ?? undefined,
      ) !== row.repositoryName
    )
      return [];
    const repository = (owner + '/' + githubRepository).toLowerCase();
    if (
      (repositories !== null && !repositories.includes(repository)) ||
      !resolveTechnicalRepositories(
        [{ owner, name: githubRepository, archived: false }],
        owner,
        type,
        customer.acronym,
        specialty ?? undefined,
      ).selected
    )
      return [];
    return [
      {
        deliveryId: row.id,
        typeName: row.typeName,
        repository,
        target: {
          serviceDeskId: ticket.serviceDeskId,
          organizationId: customer.id,
          typeId: row.typeId,
          acronym: customer.acronym,
          type,
          specialty,
          repositoryName: row.repositoryName,
          saved: { owner, repository: githubRepository },
        },
      },
    ];
  });
  return {
    requiresDelivery: ticket.technicalDeliveries.length > 0,
    organizationId: customer?.id,
    destinations,
  };
}

export function issueTarget(
  context: Awaited<ReturnType<typeof issueContext>>,
  repository: string,
  deliveryId?: string,
) {
  if (!deliveryId && !context.requiresDelivery) return null;
  if (!deliveryId)
    throw new BadRequestException('Selecione uma entrega técnica.');
  const choice = context.destinations.find(
    (row) => row.deliveryId === deliveryId && row.repository === repository,
  );
  if (!choice) throw staleDelivery();
  return choice.target;
}
export function staleDelivery() {
  return new ConflictException(
    'Confira o destino da entrega antes de vincular a issue.',
  );
}

export async function assertNoActiveIssue(
  db: Prisma.TransactionClient,
  ticketId: string,
  deliveryId: string,
) {
  const where = { ticketId, deliveryId };
  if (
    (await db.ticketGithubLink.findFirst({ where, select: { id: true } })) ||
    (await db.ticketGithubIssueAttempt.findFirst({
      where: { ...where, rejected: false, linkedAt: null },
      select: { requestId: true },
    }))
  )
    throw new ConflictException(
      'Esta entrega possui issues vinculadas ou pendentes.',
    );
}

export async function assertIssueActor(
  tx: Prisma.TransactionClient,
  user: CurrentUserPayload,
  permissions: PermissionsService,
  legacyAdmin = false,
) {
  const actor = await tx.user.findUnique({
    where: { id: user.id },
    select: { active: true, role: true, organizationId: true },
  });
  if (
    !actor?.active ||
    actor.role !== user.role ||
    (actor.organizationId ?? null) !== (user.organizationId ?? null) ||
    (!legacyAdmin &&
      !(await permissions.hasPermission(user.id, 'MANAGE_JIRA_GITHUB_ISSUES')))
  )
    throw new ForbiddenException();
}

function visibleLinks(organizationId: string | undefined) {
  return [
    { deliveryId: null },
    ...(organizationId ? [{ delivery: { organizationId } }] : []),
  ];
}

type IssueContext = Awaited<ReturnType<typeof issueContext>>;
export function visibleWhere(
  context: IssueContext,
  repositories: string[],
): Prisma.TicketGithubLinkWhereInput {
  const global = {
    repository: { in: repositories },
    OR: visibleLinks(context.organizationId),
  };
  const scoped = context.destinations
    .filter((row) => !repositories.includes(row.repository))
    .map(({ repository, deliveryId }) => ({
      repository,
      deliveryId,
      kind: 'ISSUE' as const,
    }));
  return scoped.length ? { OR: [global, ...scoped] } : global;
}

// Só remova vínculos privados cuja entrega continua idêntica à que foi
// conferida fora da transação. O predicado global mantém o acesso legado.
export function restrictedDestinations(
  current: IssueContext,
  verified: IssueContext | null,
) {
  return {
    ...current,
    destinations: current.destinations.filter((row) =>
      verified?.destinations.some(
        (previous) =>
          previous.deliveryId === row.deliveryId &&
          previous.repository === row.repository &&
          JSON.stringify(previous.target) === JSON.stringify(row.target),
      ),
    ),
  };
}
