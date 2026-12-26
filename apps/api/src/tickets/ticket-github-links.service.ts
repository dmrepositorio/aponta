import {
  confirmedNumber,
  parseConfirmation,
  reconcileAttempt,
  unavailableAttempt,
  uncertainIssues,
} from './issue-reconciliation';
import { GithubDestinations } from './github-destinations';
import { PermissionsService } from '../permissions/permissions.service';
import {
  assertIssueActor,
  issueContext,
  issueTarget,
  staleDelivery,
} from './issue-delivery';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeskAccess } from '../service-desks/desk-access';
import {
  assertListedAgentMayMutate,
  isClientRole,
} from '../service-desks/desk-policy';
import { GithubIssuePublisher } from './github-issue-publisher';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  allowedGithubRepositories,
  parseGithubLink,
} from './ticket-github-link-input';

const linkFields = {
  deliveryId: true,
  id: true,
  repository: true,
  number: true,
  kind: true,
} as const;

function visibleLinks(organizationId: string | undefined) {
  return [
    { deliveryId: null },
    ...(organizationId ? [{ delivery: { organizationId } }] : []),
  ];
}

type IssueContext = Awaited<ReturnType<typeof issueContext>>;
function visibleWhere(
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

@Injectable()
export class TicketGithubLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly scope: ScopeAccess,
    private readonly deskAccess: DeskAccess,
    private readonly config: ConfigService,
    private readonly publisher: GithubIssuePublisher,
    private readonly github: GithubDestinations,
    private readonly permissions: PermissionsService,
  ) {}

  private async authorize(user: CurrentUserPayload) {
    if (!this.flags.isEnabled('github-chamado')) throw new NotFoundException();
    if (isClientRole(user)) throw new ForbiddenException();
    const repositories = allowedGithubRepositories(
      this.config.get<string>('GITHUB_LINK_REPOSITORIES'),
    );
    return { repositories, scope: await this.scope.ticketWhere(user) };
  }

  private async canManage(
    db: Prisma.TransactionClient,
    id: string,
    user: CurrentUserPayload,
    scope: Prisma.TicketWhereInput,
  ) {
    const ticket = await db.ticket.findFirst({
      where: {
        id,
        AND: [scope],
        serviceDesk: {
          ticketSections: { some: { key: 'GITHUB', enabled: true } },
        },
      },
      select: {
        serviceDesk: {
          select: {
            listedGroupsOnly: true,
            agents: { where: { id: user.id }, select: { id: true } },
            agentGroups: {
              where: { members: { some: { id: user.id } } },
              select: {
                members: { where: { id: user.id }, select: { id: true } },
              },
            },
          },
        },
      },
    });
    if (!ticket) throw new NotFoundException();
    const desk = ticket.serviceDesk;
    if (!desk.listedGroupsOnly) return true;
    const actor = await this.deskAccess.resolve(user);
    try {
      assertListedAgentMayMutate({ desk, user, actor });
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  }

  private async readableContext(
    ticketId: string,
    user: CurrentUserPayload,
    repositories: string[],
    canManage: boolean,
  ) {
    const scoped =
      canManage && this.flags.isEnabled('github-issues-por-entrega');
    const context = await this.context(
      this.prisma,
      ticketId,
      scoped ? null : repositories,
      canManage,
    );
    if (
      !scoped ||
      !context.destinations.some(
        (row) => !repositories.includes(row.repository),
      )
    )
      return context;
    const globalOnly = () => ({
      ...context,
      destinations: context.destinations.filter((row) =>
        repositories.includes(row.repository),
      ),
    });
    if (
      !(await this.permissions.hasPermission(
        user.id,
        'MANAGE_JIRA_GITHUB_ISSUES',
      ))
    )
      return globalOnly();
    // A falha do GitHub não impede a consulta dos vínculos da lista explícita.
    const eligible = await this.github
      .privateIssueRepositories()
      .catch(() => []);
    const { scope } = await this.authorize(user);
    if (!(await this.canManage(this.prisma, ticketId, user, scope)))
      throw new ForbiddenException();
    await assertIssueActor(this.prisma, user, this.permissions);
    return this.context(this.prisma, ticketId, [...repositories, ...eligible]);
  }

  async read(ticketId: string, user: CurrentUserPayload) {
    const { repositories, scope } = await this.authorize(user);
    const canManage = await this.canManage(this.prisma, ticketId, user, scope);
    const context = await this.readableContext(
      ticketId,
      user,
      repositories,
      canManage,
    );
    const actorAllowed =
      context.destinations.length > 0 &&
      (await this.permissions.hasPermission(
        user.id,
        'MANAGE_JIRA_GITHUB_ISSUES',
      ));
    const issueDestinations = context.destinations.map(
      ({ deliveryId, typeName, repository }) => ({
        deliveryId,
        typeName,
        repository,
      }),
    );
    const links = await this.prisma.ticketGithubLink.findMany({
      where: {
        ticketId,
        ...visibleWhere(context, repositories),
      },
      select: linkFields,
      orderBy: [{ repository: 'asc' }, { number: 'asc' }],
    });
    const canCreate =
      canManage &&
      (context.requiresDelivery ? actorAllowed : repositories.length > 0) &&
      this.flags.isEnabled('github-criar-issue') &&
      this.publisher.available();
    return {
      canManage,
      canCreate,
      repositories,
      links,
      requiresDelivery: context.requiresDelivery,
      issueDestinations,
      uncertainIssues: actorAllowed
        ? await uncertainIssues(this.prisma, ticketId, user.id, context)
        : [],
      pendingIssues: issueDestinations.length
        ? await this.prisma.ticketGithubIssueAttempt.findMany({
            where: {
              ticketId,
              linkedAt: null,
              rejected: false,
              number: { not: null },
              OR: context.destinations.map(
                ({ deliveryId, repository, target }) => ({
                  deliveryId,
                  repository,
                  ...(!repositories.includes(repository) && {
                    organizationId: target.organizationId,
                    serviceDeskId: target.serviceDeskId,
                  }),
                }),
              ),
            },
            select: { deliveryId: true, repository: true, number: true },
            orderBy: { createdAt: 'asc' },
          })
        : [],
    };
  }

  private context(
    db: Prisma.TransactionClient,
    ticketId: string,
    repositories: string[] | null,
    canManage = true,
  ) {
    const owner =
      canManage && this.github.available()
        ? (
            this.config.get<string>('GITHUB_DESTINATION_OWNER') ??
            'dmrepositorio'
          )
            .trim()
            .toLowerCase()
        : null;
    return issueContext(db, ticketId, owner, repositories);
  }

  async verifyDestination(
    ticketId: string,
    repository: string,
    deliveryId: string | undefined,
    repositories: string[],
  ) {
    const context = await this.context(this.prisma, ticketId, repositories);
    const target = issueTarget(context, repository, deliveryId);
    if (target) await this.resolveTarget(target);
    return target;
  }

  private async resolveTarget(
    target: NonNullable<ReturnType<typeof issueTarget>>,
  ) {
    const result = await this.github.resolve(target, {});
    if (
      result.owner !== target.saved.owner ||
      result.repository !== target.saved.repository ||
      result.stale
    )
      throw staleDelivery();
  }

  async recheckDestination(
    tx: Prisma.TransactionClient,
    ticketId: string,
    repository: string,
    deliveryId: string | undefined,
    repositories: string[],
    expected: ReturnType<typeof issueTarget>,
  ) {
    const context = await this.context(tx, ticketId, repositories);
    const current = issueTarget(context, repository, deliveryId);
    if (JSON.stringify(current) !== JSON.stringify(expected))
      throw staleDelivery();
  }

  async management(ticketId: string, user: CurrentUserPayload) {
    const { scope } = await this.authorize(user);
    return this.canManage(this.prisma, ticketId, user, scope);
  }

  async write<T>(
    ticketId: string,
    user: CurrentUserPayload,
    run: (tx: Prisma.TransactionClient, repositories: string[]) => Promise<T>,
  ) {
    const { repositories, scope } = await this.authorize(user);
    return this.prisma.$transaction(async (tx) => {
      // Uma troca de mesa não pode separar a autorização da gravação.
      await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR UPDATE`;
      if (!(await this.canManage(tx, ticketId, user, scope)))
        throw new ForbiddenException();
      return run(tx, repositories);
    });
  }

  async create(ticketId: string, body: unknown, user: CurrentUserPayload) {
    const access = await this.authorize(user);
    if (!(await this.canManage(this.prisma, ticketId, user, access.scope)))
      throw new ForbiddenException();
    const link = parseGithubLink(body, access.repositories);
    const target =
      link.kind === 'ISSUE'
        ? await this.verifyDestination(
            ticketId,
            link.repository,
            link.deliveryId,
            access.repositories,
          )
        : null;
    if (target) await this.publisher.verifyIssue(link.repository, link.number);
    return this.write(ticketId, user, async (tx, repositories) => {
      if (!repositories.includes(link.repository))
        throw new ForbiddenException();
      if (link.kind === 'ISSUE')
        await this.recheckDestination(
          tx,
          ticketId,
          link.repository,
          link.deliveryId,
          repositories,
          target,
        );
      if (link.deliveryId) {
        await assertIssueActor(tx, user, this.permissions);
        const { deliveryId, repository, number } = link;
        const identity = { ticketId, repository, number };
        // A reserva e o vínculo são confirmados juntos. Uma divergência de entrega
        // desfaz a atualização e desvincular mais tarde não reabre a pendência.
        const pending = await tx.$queryRaw<{ deliveryId: string }[]>`
          UPDATE "TicketGithubIssueAttempt" SET "linkedAt" = CURRENT_TIMESTAMP
            WHERE "ticketId" = ${ticketId} AND "repository" = ${repository}
              AND "number" = ${number} AND "deliveryId" IS NOT NULL AND "linkedAt" IS NULL
          RETURNING "deliveryId"
        `;
        if (pending.some((row) => row.deliveryId !== deliveryId))
          throw staleDelivery();
        const existing = await tx.ticketGithubLink.findFirst({
          where: { ...identity, deliveryId, kind: 'ISSUE' },
          select: linkFields,
        });
        if (existing) return existing;
      }
      return this.storeLink(tx, ticketId, link);
    });
  }

  private async storeLink(
    tx: Prisma.TransactionClient,
    ticketId: string,
    link: ReturnType<typeof parseGithubLink>,
  ) {
    try {
      return await tx.ticketGithubLink.create({
        data: { ticketId, ...link },
        select: linkFields,
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException('Este item já está vinculado ao chamado.');
      throw error;
    }
  }

  async reconcile(ticketId: string, body: unknown, user: CurrentUserPayload) {
    const { requestId, url } = parseConfirmation(body);
    const access = await this.authorize(user);
    if (!(await this.canManage(this.prisma, ticketId, user, access.scope)))
      throw new ForbiddenException();
    await assertIssueActor(this.prisma, user, this.permissions);
    const context = await this.context(
      this.prisma,
      ticketId,
      access.repositories,
    );
    const available = await uncertainIssues(
      this.prisma,
      ticketId,
      user.id,
      context,
    );
    const attempt = available.find((row) => row.requestId === requestId);
    if (!attempt?.deliveryId) throw unavailableAttempt();
    const { deliveryId, repository } = attempt;
    const target = issueTarget(context, repository, deliveryId);
    if (!target) throw staleDelivery();
    const number = confirmedNumber(url, repository);
    if (number !== null) {
      await this.resolveTarget(target);
      await this.publisher.verifyIssue(repository, number);
    }
    return this.write(ticketId, user, async (tx, repositories) => {
      await this.recheckDestination(
        tx,
        ticketId,
        repository,
        deliveryId,
        repositories,
        target,
      );
      await assertIssueActor(tx, user, this.permissions);
      await reconcileAttempt(
        tx,
        { requestId, ticketId, deliveryId, repository, actorId: user.id },
        target,
        number,
      );
      if (number === null) return { number: null, linked: false };
      const existing = await tx.ticketGithubLink.findFirst({
        where: { ticketId, repository, number },
        select: { kind: true, deliveryId: true },
      });
      if (
        existing &&
        (existing.kind !== 'ISSUE' || existing.deliveryId !== deliveryId)
      )
        throw unavailableAttempt();
      if (!existing)
        await this.storeLink(tx, ticketId, {
          repository,
          number,
          kind: 'ISSUE',
          deliveryId,
        });
      return { number, linked: true };
    });
  }

  async remove(ticketId: string, linkId: string, user: CurrentUserPayload) {
    return this.write(ticketId, user, async (tx, repositories) => {
      const context = await this.context(tx, ticketId, repositories, false);
      const result = await tx.ticketGithubLink.deleteMany({
        where: {
          ticketId,
          id: linkId,
          repository: { in: repositories },
          OR: visibleLinks(context.organizationId),
        },
      });
      if (result.count !== 1) throw new NotFoundException();
      return { id: linkId };
    });
  }
}
