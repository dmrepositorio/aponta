import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ImapFlow,
  type FetchMessageObject,
  type ImapFlowOptions,
} from 'imapflow';
import { simpleParser } from 'mailparser';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class ImapService implements OnModuleInit {
  private readonly logger = new Logger(ImapService.name);
  private connection: ImapFlowOptions | null = null;
  private isProcessing = false;
  private readonly isEnabled: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.isEnabled = this.configService.get<string>('IMAP_ENABLED') === 'true';

    if (this.isEnabled) {
      const host = this.configService.get<string>('IMAP_HOST');
      const port = this.configService.get<number>('IMAP_PORT') || 993;
      const user = this.configService.get<string>('IMAP_USER');
      const pass = this.configService.get<string>('IMAP_PASS');
      const secure = this.configService.get<boolean>('IMAP_SECURE') ?? true;

      if (host && user && pass) {
        this.connection = {
          host,
          port,
          secure,
          auth: {
            user,
            pass,
          },
          logger: false, // disable internal noise
        };
      } else {
        this.logger.warn('IMAP config is incomplete. Poller disabled.');
      }
    }
  }

  async onModuleInit() {
    if (!this.isEnabled || !this.connection) return;
    this.logger.log(
      'IMAP Poller configured. Scheduled to check inbox periodically.',
    );
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async pollInbox() {
    if (!this.connection || this.isProcessing) return;
    this.isProcessing = true;
    // O ImapFlow não reconecta depois do logout: cada ciclo usa uma instância nova (#929).
    const client = new ImapFlow(this.connection);

    try {
      await client.connect();

      const lock = await client.getMailboxLock('INBOX');
      try {
        // O lote é lido inteiro antes de marcar mensagens: o ImapFlow trava quando outro
        // comando roda com o FETCH aberto, e a resposta seguinte nunca era lida (#929).
        const messages: FetchMessageObject[] = [];
        for await (const message of client.fetch(
          { seen: false },
          { source: true },
        )) {
          messages.push(message);
        }

        for (const message of messages) {
          try {
            if (!message.source) continue;
            const parsed = await simpleParser(message.source as any);

            const subject = parsed.subject || '';
            const textBody = parsed.text || '';
            const fromAddress = parsed.from?.value[0]?.address;

            if (fromAddress) {
              this.eventEmitter.emit('mail.inbound.received', {
                subject,
                textBody,
                fromAddress,
              });
            }

            await client.messageFlagsAdd(`${message.uid}`, ['\\Seen'], {
              uid: true,
            });
          } catch (err) {
            this.logger.error(
              `Error parsing message ${message.uid}`,
              err instanceof Error ? err.stack : String(err),
            );
          }
        }
      } finally {
        lock.release();
      }
    } catch (err) {
      this.logger.error(
        'Failed IMAP polling',
        err instanceof Error ? err.stack : String(err),
      );
    } finally {
      this.isProcessing = false;
      if (client.usable) {
        try {
          await client.logout();
        } catch (e) {
          this.logger.debug('Logout failed', e);
        }
      }
    }
  }
}
