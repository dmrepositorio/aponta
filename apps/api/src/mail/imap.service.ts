import { imapMailbox } from './imap-mailbox';
import { replyCommentIds } from './reply-thread';
import { createHash } from 'node:crypto';
import { confirmed, type InboundMail } from './inbound-mail';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ImapFlow, type ImapFlowOptions } from 'imapflow';
import { simpleParser } from 'mailparser';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class ImapService implements OnModuleInit {
  private readonly logger = new Logger(ImapService.name);
  private readonly options?: ImapFlowOptions;
  private readonly mailboxIdentity?: string;
  private readonly validity?: number;
  private readonly firstUid?: number;
  private isProcessing = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    if (configService.get<string>('IMAP_ENABLED') !== 'true') return;

    const mailbox = imapMailbox(configService);
    if (!mailbox) {
      this.logger.warn('IMAP config is incomplete. Poller disabled.');
      return;
    }

    const { host, user, pass, secure, validity, firstUid } = mailbox;
    this.firstUid = firstUid;
    this.validity = validity;
    this.mailboxIdentity = JSON.stringify([host.toLowerCase(), user, 'INBOX']);
    this.options = {
      host,
      port: configService.get<number>('IMAP_PORT') || 993,
      secure,
      auth: { user, pass },
      logger: false,
    };
  }

  onModuleInit() {
    if (!this.options) return;
    this.logger.log(
      'IMAP Poller configured. Scheduled to check inbox periodically.',
    );
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async pollInbox() {
    if (!this.options || this.isProcessing) return;
    this.isProcessing = true;
    try {
      // ImapFlow não aceita um segundo connect na mesma instância.
      await this.pollSession(new ImapFlow(this.options));
    } catch {
      this.logger.error('Failed IMAP polling');
    } finally {
      this.isProcessing = false;
    }
  }

  private async pollSession(client: ImapFlow) {
    client.on('error', () => this.logger.error('IMAP connection error'));
    try {
      await client.connect();
      const lock = await client.getMailboxLock('INBOX');
      try {
        // Após recriar a caixa, o mesmo UID pode apontar para outra mensagem.
        if (
          this.validity &&
          (!client.mailbox ||
            client.mailbox.uidValidity !== BigInt(this.validity))
        ) {
          this.logger.error(
            'IMAP UIDVALIDITY changed. Review the activation boundary.',
          );
          return;
        }
        const uids = await client.search({ seen: false }, { uid: true });
        if (!uids) return;
        for (const uid of uids) {
          if (!client.usable) break;
          if (this.firstUid && uid < this.firstUid) continue;
          try {
            await this.processMessage(client, uid);
          } catch {
            this.logger.error('IMAP message processing failed');
          }
        }
      } finally {
        lock.release();
      }
    } finally {
      if (client.usable) {
        try {
          await client.logout();
        } catch {
          this.logger.debug('IMAP logout failed');
          client.close();
        }
      } else {
        client.close();
      }
    }
  }

  private async processMessage(client: ImapFlow, uid: number) {
    // STORE dentro do iterador fetch bloqueia a fila de comandos do ImapFlow.
    const message = await client.fetchOne(
      String(uid),
      { source: true },
      { uid: true },
    );
    if (!message || !message.source) return;
    const parsed = await simpleParser(message.source);
    const fromAddress = parsed.from?.value[0]?.address;
    if (fromAddress) {
      const validity = client.mailbox && client.mailbox.uidValidity;
      if (!validity || !this.mailboxIdentity) {
        this.logger.warn('Missing IMAP mailbox identity');
        return;
      }
      // UID só é estável dentro da mesma caixa e geração.
      const deliveryKey = createHash('sha256')
        .update(JSON.stringify([this.mailboxIdentity, String(validity), uid]))
        .digest('hex');
      const outcomes = await this.eventEmitter.emitAsync(
        'mail.inbound.received',
        {
          deliveryKey,
          ...replyCommentIds(
            parsed,
            this.configService.get<string>('WEB_ORIGIN') ||
              'http://localhost:3000',
          ),
          subject: parsed.subject || '',
          textBody: parsed.text || '',
          fromAddress,
        } satisfies InboundMail,
      );
      if (outcomes.length !== 1 || !confirmed(outcomes[0])) {
        this.logger.warn('IMAP delivery not confirmed');
        return;
      }
    }
    await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
  }
}
