// Executado pelo Playwright em processo separado para exercitar a reinicialização do leitor.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { startMailbox } = require('./imap-loopback.cjs');
const { Test } = require('@nestjs/testing');
const { EventEmitterModule, EventEmitter2 } = require('@nestjs/event-emitter');
const { ConfigService } = require('@nestjs/config');
require('ts-node').register({
  transpileOnly: true,
  project: require.resolve('../apps/api/tsconfig.app.json'),
});
const { ImapService } = require('../apps/api/src/mail/imap.service');
const { MailService } = require('../apps/api/src/mail/mail.service');
const {
  TicketEventsListener,
} = require('../apps/api/src/mail/listeners/ticket-events.listener');
const {
  MailInboundListener,
} = require('../apps/api/src/comments/listeners/mail-inbound.listener');
const {
  CommentsService,
} = require('../apps/api/src/comments/comments.service');
const { MaskAccess } = require('../apps/api/src/comments/mask-access');
const { ScopeAccess } = require('../apps/api/src/core/security/scope-access');
const {
  PermissionsModule,
} = require('../apps/api/src/permissions/permissions.module');
const { PrismaModule } = require('../apps/api/src/prisma/prisma.module');
const { PrismaService } = require('../apps/api/src/prisma/prisma.service');

async function run() {
  assert.equal(process.env.E2E_TESTING, 'true');
  assert.ok(
    ['127.0.0.1', 'localhost'].includes(
      new URL(process.env.DATABASE_URL).hostname,
    ),
  );
  const [, , ticketId, outsiderId, phase] = process.argv;
  const notifications = [];
  const events = [];
  const app = await Test.createTestingModule({
    imports: [PrismaModule, PermissionsModule, EventEmitterModule.forRoot()],
    providers: [
      MailInboundListener,
      CommentsService,
      MaskAccess,
      ScopeAccess,
      TicketEventsListener,
      {
        provide: ConfigService,
        useValue: new ConfigService({ WEB_ORIGIN: 'http://localhost' }),
      },
      {
        provide: MailService,
        useValue: { sendEmail: async (mail) => notifications.push(mail) },
      },
    ],
  }).compile();
  try {
    await app.init();
    const db = app.get(PrismaService);
    const emitter = app.get(EventEmitter2);
    emitter.on('ticket.commented', (event) => events.push(event));
    const ticket = await db.ticket.findUniqueOrThrow({
      where: { id: ticketId },
      include: { requester: true, agent: true },
    });
    const outsider = await db.user.findUniqueOrThrow({
      where: { id: outsiderId },
    });
    const message = (
      uid,
      text,
      subject = ticket.protocol,
      from = ticket.requester.email,
    ) => ({
      uid,
      seen: false,
      source: [
        'From: ' + from,
        'Subject: Re: ' + subject,
        'Content-Type: text/plain; charset=UTF-8',
        '',
        text,
        '',
        '> Texto antigo oculto',
        '',
      ].join('\r\n'),
    });
    async function poll(messages, account = ticketId, validity = 5) {
      const box = await startMailbox(messages, validity);
      try {
        const config = new ConfigService({
          IMAP_ENABLED: 'true',
          IMAP_HOST: '127.0.0.1',
          IMAP_PORT: box.port,
          IMAP_SECURE: false,
          IMAP_USER: account,
          IMAP_PASS: randomUUID(),
        });
        await new ImapService(config, emitter).pollInbox();
        assert.ok(box.commands.includes('LOGOUT'));
      } finally {
        await box.close();
      }
    }
    const first = message(101, 'Primeira resposta');
    // Falha depois dos INSERTs, antes do commit. O mesmo UID precisa poder entrar de novo.
    if (phase === 'start') {
      const transaction = db.$transaction.bind(db);
      let rolledBack = false;
      db.$transaction = (run) =>
        transaction(async (tx) => {
          await run(tx);
          rolledBack = true;
          throw new Error('Rollback de teste');
        });
      try {
        await poll([first]);
      } finally {
        db.$transaction = transaction;
      }
      assert.ok(rolledBack);
      assert.equal(first.seen, false);
      assert.equal(events.length, 0);
    }
    if (phase === 'start') {
      first.failStore = true;
      const unrelated = message(100, 'Sem chamado', 'Outro assunto');
      const denied = message(
        102,
        'Acesso indevido',
        ticket.protocol,
        outsider.email,
      );
      await poll([unrelated, first, denied]);
      assert.deepEqual(
        [unrelated.seen, first.seen, denied.seen],
        [true, false, true],
      );
      assert.equal(events.length, 1);
      process.env.FEATURE_RBAC_PERMISSION_ONLY = 'true';
      await db.permissionGroupUser.deleteMany({
        where: { userId: outsiderId },
      });
      assert.equal(
        await app.get(ScopeAccess).ticketReadScope(outsider),
        'none',
      );
      const blocked = message(
        106,
        'Sem acesso',
        ticket.protocol,
        outsider.email,
      );
      await poll([blocked]);
      assert.ok(blocked.seen);
      assert.equal(events.length, 1);
    } else {
      const second = message(103, 'Segunda resposta');
      const unrelated = message(104, 'Sem chamado', 'Outro assunto');
      await poll([first, second, unrelated]);
      assert.deepEqual(
        [first.seen, second.seen, unrelated.seen],
        [true, true, true],
      );
      assert.equal(events.length, 1);
      const concurrent = [
        message(105, 'Concorrente'),
        message(105, 'Concorrente'),
      ];
      await Promise.all(concurrent.map((item) => poll([item])));
      assert.ok(concurrent.every((item) => item.seen));
      assert.equal(events.length, 2);
      await poll([message(101, 'Outra geração')], ticketId, 6);
      await poll([message(101, 'Outra conta')], ticketId + '-other');
      assert.equal(events.length, 4);
    }
    assert.equal(notifications.length, events.length);
    assert.ok(notifications.every((mail) => mail.to === ticket.agent.email));
    assert.doesNotMatch(
      JSON.stringify([events, notifications]),
      /deliveryKey|inboundMailReceipt|Texto antigo oculto/,
    );
  } finally {
    await app.close();
  }
}
run().catch((error) => {
  console.error(
    error.name,
    error.code,
    error.stack
      ?.split('\n')
      .filter((line) => line.includes('imap-replies.cjs'))
      .join('\n'),
  );
  process.exitCode = 1;
});
