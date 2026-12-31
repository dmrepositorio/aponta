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
  ) {}

  @OnEvent('mail.inbound.received', { suppressErrors: false })
  async handleInboundEmail(payload: InboundMail): Promise<MailOutcome> {
    const protocol = payload.subject.match(/AP-\d{4}-\d+/i)?.[0].toUpperCase();
    if (!protocol || !payload.fromAddress) return 'ignored';

    const content = payload.textBody.split(/^(?:On |Em |De:|>)/im, 1)[0].trim();
    if (!content) return 'ignored';
    const ticket = await this.prisma.ticket.findUnique({ where: { protocol } });
    if (!ticket) return 'ignored';
    const user = await this.prisma.user.findUnique({
      where: { email: payload.fromAddress },
    });
    if (!user) return 'ignored';

    const afterCommit: Array<() => void> = [];
    try {
      const outcome = await this.prisma.$transaction<MailOutcome>(
        async (db) => {
          // O conflito espera a outra transação. Rollback libera a entrega para nova tentativa.
          const receipt = await db.inboundMailReceipt.createMany({
            data: [{ deliveryKey: payload.deliveryKey }],
            skipDuplicates: true,
          });
          if (!receipt.count) return 'duplicate';
          await this.commentsService
            .withTransaction(db, afterCommit)
            .create(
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
