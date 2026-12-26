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
  id: true,
  repository: true,
  number: true,
  kind: true,
} as const;

@Injectable()
export class TicketGithubLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly scope: ScopeAccess,
    private readonly deskAccess: DeskAccess,
    private readonly config: ConfigService,
    private readonly publisher: GithubIssuePublisher,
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

  async read(ticketId: string, user: CurrentUserPayload) {
    const { repositories, scope } = await this.authorize(user);
    const canManage = await this.canManage(this.prisma, ticketId, user, scope);
    const links = await this.prisma.ticketGithubLink.findMany({
      where: { ticketId, repository: { in: repositories } },
      select: linkFields,
      orderBy: [{ repository: 'asc' }, { number: 'asc' }],
    });
    const canCreate =
      canManage &&
      repositories.length > 0 &&
      this.flags.isEnabled('github-criar-issue') &&
      this.publisher.available();
    return { canManage, canCreate, repositories, links };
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
    return this.write(ticketId, user, async (tx, repositories) => {
      const link = parseGithubLink(body, repositories);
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
          throw new ConflictException(
            'Este item já está vinculado ao chamado.',
          );
        throw error;
      }
    });
  }

  async remove(ticketId: string, linkId: string, user: CurrentUserPayload) {
    return this.write(ticketId, user, async (tx, repositories) => {
      const result = await tx.ticketGithubLink.deleteMany({
        where: { ticketId, id: linkId, repository: { in: repositories } },
      });
      if (result.count !== 1) throw new NotFoundException();
      return { id: linkId };
    });
  }
}
