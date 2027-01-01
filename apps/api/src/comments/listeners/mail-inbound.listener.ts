import { FeatureFlagsService } from '../../feature-flags/feature-flags.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { InboundMail, MailOutcome } from '../../mail/inbound-mail';
import { PrismaService } from '../../prisma/prisma.service';
import { CommentsService } from '../comments.service';

@Injectable()
export class MailInboundListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commentsService: CommentsService,
    private readonly flags: FeatureFlagsService,
  ) {}

  private async resolveTicket(payload: InboundMail) {
    const protocol = payload.subject.match(/AP-\d{4}-\d+/i)?.[0].toUpperCase();
    const ids = payload.replyCommentIds;
    if (!ids || !this.flags.isEnabled('public-reply-email')) {
      return protocol
        ? this.prisma.ticket.findUnique({ where: { protocol } })
        : null;
    }

    // Nunca redirecionar uma conversa ambígua pelo texto editável do assunto.
    if (!ids.length) return null;
    const comments = await this.prisma.comment.findMany({
      where: { id: { in: ids }, isInternal: false },
      select: {
        ticket: { select: { id: true, protocol: true, requesterId: true } },
      },
    });
    const ticket = comments[0]?.ticket;
    if (
      !ticket ||
      comments.length !== ids.length ||
      comments.some((comment) => comment.ticket.id !== ticket.id) ||
      (protocol && protocol !== ticket.protocol)
    )
      return null;
    return ticket;
  }

  @OnEvent('mail.inbound.received', { suppressErrors: false })
  async handleInboundEmail(payload: InboundMail): Promise<MailOutcome> {
    if (!payload.fromAddress) return 'ignored';

    const content = payload.textBody
      .split(/(?:^\s*>|\n(?:On |Em |De:|>))/i, 1)[0]
      .trim();
    if (!content) return 'ignored';
    const ticket = await this.resolveTicket(payload);
    if (!ticket) return 'ignored';
    const user = await this.prisma.user.findUnique({
      where: { email: payload.fromAddress },
    });
    if (!user) return 'ignored';
    if (
      payload.replyCommentIds &&
      this.flags.isEnabled('public-reply-email') &&
      ticket.requesterId !== user.id
    )
      return 'ignored';

    const afterCommit: Array<() => void> = [];
    try {
      const outcome = await this.prisma.$transaction<MailOutcome>(
        async (db) => {
          // O conflito espera a outra transação. Rollback libera a entrega para nova tentativa.
          const receipt = await db.inboundMailReceipt.createMany({
            ['data']: [{ deliveryKey: payload.deliveryKey }],
            skipDuplicates: true,
          });
          if (!receipt.count) return 'duplicate';
          await this.commentsService.withTransaction(db, afterCommit).create(
            ticket.id,
            { content, isInternal: false },
            {
              id: user.id,
              email: user.email,
              role: user.role,
              organizationId: user.organizationId,
            },
          );
          return 'created';
        },
      );
      for (const dispatch of afterCommit) dispatch();
      return outcome;
    } catch (error) {
      // A autorização do comentário usa o mesmo resultado para chamado invisível e ausente.
      if (error instanceof NotFoundException) return 'ignored';
      throw error;
    }
  }
}
