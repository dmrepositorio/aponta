import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { MaskAccess } from '../../comments/mask-access';
import { FEATURE_FLAGS } from '../../feature-flags/feature-flags';
import { FeatureFlagsService } from '../../feature-flags/feature-flags.service';
import { PermissionsService } from '../../permissions/permissions.service';
import { MailService } from '../mail.service';
import { TicketEventsListener } from './ticket-events.listener';

const origin = 'https://aponta.example.invalid';
const requesterEmail = 'cliente@example.invalid';
const agentEmail = 'suporte@example.invalid';
const mailbox = 'retorno@example.invalid';
const event = {
  ticket: {
    id: 't1',
    title: 'Impressora <img src=x> & rede',
    protocol: 'AP-2026-0007',
    status: 'PENDING_CUSTOMER',
    description: 'histórico protegido',
  },
  comment: {
    id: '58ed1654-aaf7-48a3-a012-536c676113ae',
    authorId: 'u1',
    content:
      '<p>Olá! <strong>Teste</strong> &amp; confirme.</p><ol><li>Reinicie</li><li>Imprima</li></ol>',
    isInternal: false,
    author: { name: 'Nome protegido' },
    attachments: [{ fileUrl: '/uploads/privado.pdf' }],
  },
  authorRole: Role.AGENT as Role,
  requesterEmail,
  agentEmail,
  authorEmail: agentEmail,
};
const defaults = {
  WEB_ORIGIN: origin + '/',
  FEATURE_PUBLIC_REPLY_EMAIL: 'true',
  IMAP_ENABLED: 'true',
  IMAP_HOST: 'imap.example.invalid',
  IMAP_USER: mailbox,
  IMAP_PASS: 'synthetic-only',
};

async function setup(
  overrides: Record<string, string | undefined> = {},
  portal = false,
) {
  const env = { ...defaults, ...overrides };
  const sendEmail = jest.fn().mockResolvedValue(true);
  const moduleRef = await Test.createTestingModule({
    providers: [
      TicketEventsListener,
      MaskAccess,
      { provide: MailService, useValue: { sendEmail } },
      { provide: ConfigService, useValue: new ConfigService(env) },
      {
        provide: FeatureFlagsService,
        useValue: new FeatureFlagsService(FEATURE_FLAGS, env),
      },
      {
        provide: PermissionsService,
        useValue: {
          hasPermission: async (_: string, key: string) =>
            portal && key === 'ACCESS_CLIENT_PORTAL',
        },
      },
    ],
  }).compile();
  const listener = moduleRef.get(TicketEventsListener);
  return {
    sendEmail,
    notify: async (payload: typeof event = event) => {
      await listener.handleTicketCommentedEvent(payload);
      return sendEmail.mock.calls[0]?.[0];
    },
  };
}

describe('E-mail de resposta pública #901', () => {
  it('usa a própria caixa de envio somente com marco de ativação completo', async () => {
    const shared = {
      IMAP_USE_SMTP_CREDENTIALS: 'true',
      IMAP_HOST: '',
      IMAP_USER: '',
      IMAP_PASS: '',
      SMTP_HOST: 'mail.example.invalid',
      SMTP_USER: mailbox,
      SMTP_PASS: 'smtp-only',
      IMAP_UIDVALIDITY: '5',
    };
    const incomplete = await setup(shared);
    expect((await incomplete.notify()).replyTo).toBeUndefined();
    const active = await setup({ ...shared, IMAP_START_UID: '101' });
    const mail = await active.notify();
    expect(mail.replyTo).toBe(mailbox);
    expect(mail.text).toContain('Responder');
  });
  it('oferece a conversa em HTML e texto com protocolo, estado e botão', async () => {
    const { notify, sendEmail } = await setup({
      SMTP_REPLY_TO: 'alias@example.invalid',
    });
    const mail = await notify();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(mail.html).toEqual(expect.any(String));
    expect(mail.to).toBe(requesterEmail);
    expect(mail.subject).toBe('[Aponta] Nova resposta no chamado AP-2026-0007');
    expect(mail.replyTo).toBe('alias@example.invalid');
    expect(mail.messageId).toBe(
      '<aponta.reply.' + event.comment.id + '@aponta.example.invalid>',
    );
    expect(mail.html).toContain('Impressora &lt;img src=x&gt; &amp; rede');
    expect(mail.html).toContain('<strong>Teste</strong>');
    expect(mail.html).toContain('<li>Reinicie</li>');
    expect(mail.html).toContain('cid:marca@aponta');
    expect(mail.html.match(/<img /g)).toHaveLength(1);
    expect(mail.html).toMatch(
      /<td[^>]*><img [^>]*src="cid:marca@aponta"[^>]*><\/td>\s*<td[^>]*>Aponta<\/td>/,
    );
    expect(mail.html).toContain('bgcolor="#008561"');
    expect(mail.html).toContain('border-radius:999px');
    expect(mail.html).toContain('Ver chamado');
    expect(mail.text).toContain('Olá! Teste & confirme.');
    expect(mail.text).not.toContain('<strong>');
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain('AP-2026-0007');
      expect(part).toContain('Aguardando sua confirmação');
      expect(part).toContain('Imprima');
      expect(part).toContain('Responder');
      expect(part).not.toMatch(/mantenha|no assunto/i);
      expect(part).toContain(origin + '/tickets/t1?tab=comunicacao');
      expect(part).not.toMatch(
        /Nome protegido|privado.pdf|histórico protegido|suporte@/,
      );
    }
  });
  it.each([
    'Veja /uploads/privado.pdf agora',
    'Veja https://aponta.example.invalid/uploads/privado.pdf?token=abc agora',
    '<p>Veja <a href="/uploads/privado.pdf">https://aponta.example.invalid&#47;uploads/privado.pdf</a> agora</p>',
    '<p>Veja /up<strong>loads/privado.pdf</strong> agora</p>',
  ])('mantém anexos no portal ao citar %s', async (content) => {
    const { notify } = await setup();
    const mail = await notify({
      ...event,
      ticket: { ...event.ticket, title: 'Pedido /uploads/oculto.pdf' },
      comment: { ...event.comment, content },
    });
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain('Veja [anexo no Aponta] agora');
      expect(part).toContain('Pedido [anexo no Aponta]');
      expect(part).not.toMatch(/uploads|privado|oculto|token=abc/);
      expect(part).toContain(origin + '/tickets/t1?tab=comunicacao');
    }
  });
  it('retira código ativo, imagens remotas, estilos e links diretos do comentário', async () => {
    const { notify } = await setup();
    const content =
      '<p style="color:red" onclick="intruso()">Tudo certo</p><script>intruso()</script><img src="https://evil.invalid/x"><a href="javascript:intruso()">Link</a><a href="/uploads/file">Arquivo</a>';
    const mail = await notify({
      ...event,
      comment: { ...event.comment, content },
    });
    expect(mail.replyTo).toBe(mailbox);
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain('Tudo certo');
      expect(part).toContain('Arquivo');
      expect(part).not.toMatch(
        /intruso|evil.invalid|javascript:|onclick|color:red|uploads/,
      );
    }
  });
  it.each([
    { IMAP_ENABLED: 'false' },
    { IMAP_PASS: '' },
    { IMAP_HOST: '' },
    { IMAP_USER: 'login' },
    { SMTP_REPLY_TO: 'inválido' },
  ])(
    'sem retorno utilizável, orienta consulta no Aponta',
    async (overrides) => {
      const { notify } = await setup(overrides);
      const mail = await notify();
      expect(mail.replyTo).toBeUndefined();
      for (const part of [mail.html, mail.text]) {
        expect(part).not.toContain('Responder');
        expect(part).toContain('Ver chamado');
      }
    },
  );
  it('conserva quebras e sinais em mensagem sem HTML', async () => {
    const { notify } = await setup();
    const mail = await notify({
      ...event,
      comment: { ...event.comment, content: 'Valor < 5 & 2\nPronto!' },
    });
    expect(mail.text).toContain('Valor < 5 & 2\nPronto!');
    expect(mail.html).toMatch(/Valor &lt; 5 &amp; 2<br\s*\/?>Pronto!/);
  });
  it('mantém a flag desligada por padrão e não inclui conteúdo no aviso legado', async () => {
    expect(
      FEATURE_FLAGS.find((flag) => flag.key === 'public-reply-email')
        ?.defaultValue,
    ).toBe(false);
    const { notify } = await setup({ FEATURE_PUBLIC_REPLY_EMAIL: 'false' });
    const mail = await notify();
    expect(mail.text).toContain('Há um novo comentário');
    expect(mail.html).toBeUndefined();
    expect(mail.text).not.toContain('Imprima');
  });
  it('não envia nota, nem devolve a resposta do solicitante a ele', async () => {
    const { notify, sendEmail } = await setup();
    await notify({ ...event, comment: { ...event.comment, isInternal: true } });
    expect(sendEmail).not.toHaveBeenCalled();
    const mail = await notify({
      ...event,
      authorEmail: requesterEmail,
      authorRole: Role.CLIENT,
    });
    expect(mail.to).toBe(agentEmail);
    expect(mail.html).toBeUndefined();
    expect(mail.text).not.toContain('Imprima');
  });
  it.each([false, true])(
    'não amplia conteúdo de outro cliente, por permissões %s',
    async (flag) => {
      const { notify } = await setup(
        { FEATURE_RBAC_PERMISSION_ONLY: String(flag) },
        true,
      );
      const mail = await notify({
        ...event,
        authorRole: flag ? Role.AGENT : Role.CLIENT_MASTER,
      });
      expect(mail?.html).toBeUndefined();
      expect(mail?.text ?? '').not.toContain('Imprima');
    },
  );
});
