import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Comment, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { DeskAccess } from '../service-desks/desk-access';
import { ScopeAccess } from '../core/security/scope-access';
import { TenantHelper } from '../core/security/tenant.helper';
import { MaskAccess } from './mask-access';

/** Autor do comentário: SOMENTE id, nome e papel (nunca e-mail, telefone etc.). */
export interface CommentAuthorView {
  id: string;
  /** Nulo quando o leitor não pode ver o nome da equipe e o autor é da equipe (nome oculto). */
  name: string | null;
  role: Role;
  /** Classificação do autor para o selo no front: 'CLIENT' ou 'TEAM' (issue 559). */
  authorKind: 'CLIENT' | 'TEAM';
}

const CLIENT_ROLES: Role[] = [Role.CLIENT, Role.CLIENT_MASTER];

function toCommentAuthorView(
  author: { id: string; name: string; role: Role } | null | undefined,
  hideTeamNames: boolean,
  authorKind: 'CLIENT' | 'TEAM',
): CommentAuthorView | null {
  if (!author) return null;
  const hideName = hideTeamNames && !CLIENT_ROLES.includes(author.role);
  return {
    id: author.id,
    name: hideName ? null : author.name,
    role: author.role,
    authorKind,
  };
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
    private readonly maskAccess: MaskAccess,
    @Optional() private readonly deskAccess?: DeskAccess,
    @Optional() private readonly scope?: ScopeAccess,
  ) {}

  withTransaction(
    database: Prisma.TransactionClient,
    afterCommit: Array<() => void>,
  ) {
    const events = {
      emit: (name: string, payload: unknown) => {
        afterCommit.push(() => {
          this.eventEmitter.emit(name, payload);
        });
        return true;
      },
    } as EventEmitter2;
    return new CommentsService(
      database as PrismaService,
      events,
      this.maskAccess,
      this.deskAccess,
      this.scope,
    );
  }

  /**
   * Creates a comment on a ticket. `isInternal` is only honored for callers
   * who may post internal notes (MaskAccess); for everyone else it is forced
   * to `false` server-side no matter what the request body contained, so a
   * client can never publish a comment other clients can't see, nor probe the
   * internal-note channel.
   */
  async create(
    ticketId: string,
    dto: CreateCommentDto,
    currentUser: CurrentUserPayload,
  ): Promise<Comment> {
    const ticketForAuth = await this.assertTicketVisibleTo(
      ticketId,
      currentUser,
    );

    const isInternal =
      (dto.isInternal ?? false) &&
      (await this.maskAccess.canPostInternalNotes(currentUser));

    if (isInternal && ticketForAuth.serviceDesk) {
      assertListedAgentMayMutate({
        desk: ticketForAuth.serviceDesk,
        user: currentUser,
        actor: await this.deskAccess?.resolve(currentUser),
      });
    }

    const comment = await this.prisma.comment.create({
      data: {
        content: dto.content,
        isInternal,
        ticketId,
        authorId: currentUser.id,
      },
      include: {
        author: { select: { email: true } },
      },
    });

    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        requester: { select: { email: true } },
        agent: { select: { email: true } },
      },
    });

    if (ticket) {
      this.eventEmitter.emit('ticket.commented', {
        ticket,
        comment,
        authorEmail: comment.author?.email,
        requesterEmail: ticket.requester?.email,
        agentEmail: ticket.agent?.email,
      });
    }

    return comment;
  }

  /**
   * Lists a ticket's comments in chronological order. Internal comments are
   * filtered out at the database query level for readers who may not view
   * them (never fetched-then-filtered in memory), so such a reader can never
   * receive an internal note through this endpoint.
   */
  async findByTicket(
    ticketId: string,
    currentUser: CurrentUserPayload,
  ): Promise<Array<Comment & { author: CommentAuthorView | null }>> {
    await this.assertTicketVisibleTo(ticketId, currentUser);

    const [canViewInternal, canViewNames] = await Promise.all([
      this.maskAccess.canViewInternalNotes(currentUser),
      this.maskAccess.canViewTeamMemberNames(currentUser),
    ]);
    const where: Prisma.CommentWhereInput = { ticketId };
    if (!canViewInternal) {
      where.isInternal = false;
    }

    return this.listComments(where, !canViewNames);
  }

  private async listComments(
    where: Prisma.CommentWhereInput,
    hideTeamNames: boolean,
  ): Promise<Array<Comment & { author: CommentAuthorView | null }>> {
    const comments = await this.prisma.comment.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, name: true, role: true } },
        // Só os anexos: o apontamento de origem (horas e valores) não pode chegar ao cliente (#732).
        sourceWorklog: {
          select: {
            attachments: {
              select: {
                id: true,
                originalName: true,
                mimeType: true,
                fileUrl: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    // Batch: authorKind para cada autor único — evita N queries quando possível.
    const uniqueAuthors = comments
      .map((c) => c.author)
      .filter((a): a is NonNullable<typeof a> => a != null);
    const authorKindMap = new Map<string, 'CLIENT' | 'TEAM'>();
    await Promise.all(
      uniqueAuthors
        .filter((a) => !authorKindMap.has(a.id))
        .map(async (a) => {
          authorKindMap.set(a.id, await this.maskAccess.authorKindFor(a));
        }),
    );

    return comments.map(({ sourceWorklog, ...comment }) => ({
      ...comment,
      attachments: sourceWorklog?.attachments,
      author: toCommentAuthorView(
        comment.author,
        hideTeamNames,
        authorKindMap.get(comment.author?.id ?? '') ?? 'TEAM',
      ),
    }));
  }

  /**
   * Leitura de quem não tem a comunicação interna, isto é, o portal do cliente (#903). Não usa a
   * MaskAccess: com `rbac-permission-only` desligada ela libera nota interna e nome da equipe ao
   * CLIENT_MASTER, o que só não vazava porque o controller recusava a leitura. O chamado passa
   * pelo mesmo escopo da lista de chamados, que barra outra organização.
   */
  async findPublicByTicket(
    ticketId: string,
    currentUser: CurrentUserPayload,
  ): Promise<Array<Comment & { author: CommentAuthorView | null }>> {
    const scopeWhere = this.scope
      ? await this.scope.ticketWhere(currentUser)
      : TenantHelper.getTicketWhere(currentUser);
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId, AND: [scopeWhere] },
      select: { id: true },
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }
    return this.listComments({ ticketId, isInternal: false }, true);
  }

  /**
   * Loads the ticket and enforces CLIENT ownership, reusing the exact
   * pattern from TicketsService.findOne: a CLIENT interacting with a ticket
   * they do not request gets NotFoundException (NOT ForbiddenException) so
   * the existence of other users' tickets is never leaked.
   *
   * Escopo (lote 2e2, #584): ScopeAccess.ticketReadScope. Só quem fica restrito aos
   * próprios chamados (CLIENT; ou, com a flag ligada, quem só tem VIEW_OWN_TICKETS)
   * é barrado. CLIENT_MASTER de outra organização e AGENT sem vínculo à mesa ainda
   * leem e comentam (CARACTERIZAÇÃO da Fase 0, sem decisão do dono para estreitar).
   */
  private async assertTicketVisibleTo(
    ticketId: string,
    currentUser: CurrentUserPayload,
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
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
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }
    const readScope = this.scope
      ? await this.scope.ticketReadScope(currentUser)
      : currentUser.role === Role.CLIENT
        ? 'own'
        : 'unrestricted';
    if (
      readScope === 'none' ||
      (readScope === 'own' && ticket.requesterId !== currentUser.id)
    ) {
      // Deliberately NotFoundException (not Forbidden): do not leak the
      // existence of other users' tickets to a CLIENT.
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }
    return ticket;
  }
}
