import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { ImapService } from './imap.service';

jest.mock('imapflow', () => ({ ImapFlow: jest.fn() }));
jest.mock('mailparser', () => ({ simpleParser: jest.fn() }));

const config = {
  WEB_ORIGIN: 'https://aponta.example.invalid',
  IMAP_ENABLED: 'true',
  IMAP_HOST: 'imap.example.invalid',
  IMAP_PORT: 993,
  IMAP_USER: 'user',
  IMAP_PASS: 'pass',
};

function session() {
  const release = jest.fn();
  return {
    mailbox: { uidValidity: BigInt(5) },
    on: jest.fn(),
    connect: jest.fn(),
    getMailboxLock: jest.fn().mockResolvedValue({ release }),
    release,
    search: jest.fn().mockResolvedValue([1001]),
    fetch: jest.fn(async function* () {
      yield { uid: 1001, source: Buffer.from('mock email') };
    }),
    fetchOne: jest
      .fn()
      .mockResolvedValue({ uid: 1001, source: Buffer.from('mock email') }),
    messageFlagsAdd: jest.fn().mockResolvedValue(true),
    logout: jest.fn().mockResolvedValue(true),
    close: jest.fn(),
    usable: true,
  };
}

describe('ImapService', () => {
  let service: ImapService;
  let client: ReturnType<typeof session>;
  let eventEmitter: EventEmitter2;
  let errors: jest.SpyInstance;

  beforeEach(() => {
    errors = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    client = session();
    jest
      .mocked(ImapFlow)
      .mockReset()
      .mockReturnValue(client as unknown as ImapFlow);
    (simpleParser as jest.Mock).mockReset().mockResolvedValue({
      subject: 'Re: [Aponta] Chamado TKT-12345',
      text: 'My reply text',
      from: { value: [{ address: 'test@client.com' }] },
    });
    eventEmitter = new EventEmitter2();
    jest.spyOn(eventEmitter, 'emitAsync').mockResolvedValue(['created']);
    service = new ImapService(new ConfigService(config), eventEmitter);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const shared = {
    ...config,
    IMAP_USE_SMTP_CREDENTIALS: 'true',
    SMTP_HOST: 'mail.example.invalid',
    SMTP_USER: 'aponta@example.invalid',
    SMTP_PASS: 'smtp-only',
    IMAP_UIDVALIDITY: '5',
    IMAP_START_UID: '1001',
  };

  it('usa o mesmo servidor com TLS e não consome o acervo anterior', async () => {
    client.search.mockResolvedValue([999, 1000, 1001]);
    await new ImapService(
      new ConfigService({ ...shared, IMAP_SECURE: false }),
      eventEmitter,
    ).pollInbox();
    expect(ImapFlow).toHaveBeenCalledWith(
      expect.objectContaining({
        host: shared.SMTP_HOST,
        secure: true,
        port: 993,
        auth: { user: shared.SMTP_USER, pass: shared.SMTP_PASS },
      }),
    );
    expect(client.fetchOne.mock.calls.map(([uid]) => uid)).toEqual(['1001']);
    expect(client.messageFlagsAdd.mock.calls.map(([uid]) => uid)).toEqual([
      '1001',
    ]);
  });

  it.each([
    { IMAP_START_UID: undefined },
    { IMAP_START_UID: '0' },
    { IMAP_UIDVALIDITY: '-3' },
    { IMAP_UIDVALIDITY: '4294967296' },
    { SMTP_PASS: '' },
    { IMAP_ENABLED: 'false' },
  ])('recusa configuração incompleta %j', async (override) => {
    await new ImapService(
      new ConfigService({ ...shared, ...override }),
      eventEmitter,
    ).pollInbox();
    expect(client.connect).not.toHaveBeenCalled();
  });

  it('interrompe antes da busca se a geração da caixa mudou', async () => {
    client.mailbox.uidValidity = BigInt(6);
    await new ImapService(new ConfigService(shared), eventEmitter).pollInbox();
    expect(client.search).not.toHaveBeenCalled();
    expect(client.release).toHaveBeenCalled();
    expect(client.logout).toHaveBeenCalled();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  const commentId = '58ed1654-aaf7-48a3-a012-536c676113ae';
  const messageId = '<aponta.reply.' + commentId + '@aponta.example.invalid>';
  it.each([
    { inReplyTo: messageId },
    { references: messageId },
    { references: ['<other@test.invalid>', messageId], inReplyTo: messageId },
  ])('encaminha referência sem depender do assunto %j', async (headers) => {
    (simpleParser as jest.Mock).mockResolvedValueOnce({
      ...headers,
      text: 'Resolvido',
      from: { value: [{ address: 'test@client.com' }] },
    });
    await service.pollInbox();
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'mail.inbound.received',
      expect.objectContaining({ subject: '', replyCommentIds: [commentId] }),
    );
  });

  it('should fetch unseen emails and emit event', async () => {
    await service.pollInbox();

    expect(client.connect).toHaveBeenCalled();
    expect(client.getMailboxLock).toHaveBeenCalledWith('INBOX');
    expect(client.search).toHaveBeenCalledWith({ seen: false }, { uid: true });
    expect(client.fetchOne).toHaveBeenCalledWith(
      '1001',
      { source: true },
      { uid: true },
    );
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'mail.inbound.received',
      {
        deliveryKey: expect.stringMatching(/^[a-f0-9]{64}$/),
        subject: 'Re: [Aponta] Chamado TKT-12345',
        textBody: 'My reply text',
        fromAddress: 'test@client.com',
      },
    );
    expect(client.messageFlagsAdd).toHaveBeenCalledWith('1001', ['\\Seen'], {
      uid: true,
    });
    expect(client.release).toHaveBeenCalled();
    expect(client.logout).toHaveBeenCalled();
  });

  it.each([
    ['Sem protocolo', 'Re: AP-2026-0007'],
    ['Re: AP-2026-0007', 'Sem protocolo'],
  ])('entrega ambos os assuntos em ordem, %s e %s', async (first, second) => {
    client.search.mockResolvedValue([13, 1001]);
    client.fetchOne.mockResolvedValueOnce({
      uid: 13,
      source: Buffer.from('first'),
    });
    for (const subject of [first, second]) {
      (simpleParser as jest.Mock).mockResolvedValueOnce({
        subject,
        text: 'Resposta',
        from: { value: [{ address: 'test@example.invalid' }] },
      });
    }
    await service.pollInbox();
    const subjects = jest
      .mocked(eventEmitter.emitAsync)
      .mock.calls.map(([, event]) => event.subject);
    expect(subjects).toEqual([first, second]);
    expect(client.messageFlagsAdd).toHaveBeenCalledTimes(2);
  });

  it('termina cada leitura antes de marcar e buscar o próximo UID', async () => {
    const commands: string[] = [];
    client.search.mockResolvedValue([13, 1001]);
    client.fetchOne.mockImplementation(async (uid: string) => {
      commands.push('fetch ' + uid);
      await Promise.resolve();
      commands.push('done ' + uid);
      return { uid: Number(uid), source: Buffer.from('mock email') };
    });
    client.messageFlagsAdd.mockImplementation(async (uid: string) => {
      commands.push('store ' + uid);
      return true;
    });
    await service.pollInbox();
    expect(commands).toEqual([
      'fetch 13',
      'done 13',
      'store 13',
      'fetch 1001',
      'done 1001',
      'store 1001',
    ]);
  });

  it('abre nova sessão após caixa vazia e recebe mensagem no ciclo seguinte', async () => {
    client.search.mockResolvedValue([]);
    await service.pollInbox();
    expect(client.logout).toHaveBeenCalled();
    expect(client.fetchOne).not.toHaveBeenCalled();
    const next = session();
    jest.mocked(ImapFlow).mockReturnValue(next as unknown as ImapFlow);
    await service.pollInbox();
    expect(ImapFlow).toHaveBeenCalledTimes(2);
    expect(next.messageFlagsAdd).toHaveBeenCalled();
    expect(next.logout).toHaveBeenCalled();
  });

  it('não sobrepõe ciclos durante o logout', async () => {
    let finish!: () => void;
    let started!: () => void;
    const closing = new Promise<void>((resolve) => {
      started = resolve;
    });
    client.search.mockResolvedValue([]);
    client.logout.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
          started();
        }),
    );
    const first = service.pollInbox();
    await closing;
    await service.pollInbox();
    finish();
    await first;
    expect(client.connect).toHaveBeenCalledTimes(1);
  });

  it('libera a conexão interrompida e volta a consultar sem expor dados do servidor', async () => {
    client.connect.mockRejectedValueOnce(new Error('synthetic-private'));
    client.usable = false;
    await service.pollInbox();
    expect(client.close).toHaveBeenCalled();
    client.usable = true;
    await service.pollInbox();
    expect(client.search).toHaveBeenCalledTimes(1);
    expect(errors.mock.calls.flat().join(' ')).not.toContain(
      'synthetic-private',
    );
  });

  it('trata erros de socket e logout sem expor conteúdo', async () => {
    const failure = new Error('synthetic-private');
    client.logout.mockRejectedValueOnce(failure);
    await service.pollInbox();
    const handleError = client.on.mock.calls.find(
      ([name]) => name === 'error',
    )?.[1];
    expect(handleError).toEqual(expect.any(Function));
    handleError(failure);
    expect(errors).toHaveBeenCalled();
    expect(errors.mock.calls.flat().join(' ')).not.toContain(
      'synthetic-private',
    );
    expect(client.close).toHaveBeenCalled();
  });

  it('mantém pendentes mensagens sem leitura ou com erro e continua o lote', async () => {
    client.search.mockResolvedValue([7, 8, 9, 1001]);
    client.fetchOne
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce({ uid: 8 })
      .mockResolvedValueOnce({ uid: 9, source: Buffer.from('invalid') });
    (simpleParser as jest.Mock).mockRejectedValueOnce(
      new Error('synthetic-private'),
    );
    await service.pollInbox();
    expect(client.messageFlagsAdd).toHaveBeenCalledTimes(1);
    expect(client.messageFlagsAdd).toHaveBeenCalledWith('1001', ['\\Seen'], {
      uid: true,
    });
    expect(errors.mock.calls.flat().join(' ')).not.toContain(
      'synthetic-private',
    );
  });

  it.each([{ IMAP_ENABLED: 'false' }, { IMAP_HOST: '' }])(
    'não conecta se desativado ou incompleto',
    async (overrides) => {
      const disabled = new ImapService(
        new ConfigService({ ...config, ...overrides }),
        eventEmitter,
      );
      await disabled.pollInbox();
      expect(client.connect).not.toHaveBeenCalled();
    },
  );
  it('aguarda o resultado antes de confirmar a leitura', async () => {
    let finish!: (answers: string[]) => void;
    const pending = new Promise<string[]>((resolve) => {
      finish = resolve;
    });
    jest.mocked(eventEmitter.emitAsync).mockReturnValueOnce(pending);
    const poll = service.pollInbox();
    await new Promise((resolve) => setImmediate(resolve));
    expect(eventEmitter.emitAsync).toHaveBeenCalledTimes(1);
    expect(client.messageFlagsAdd).not.toHaveBeenCalled();
    finish(['created']);
    await poll;
    expect(client.messageFlagsAdd).toHaveBeenCalledTimes(1);
  });

  it('deixa sem marca falhas e ausência de confirmação, mas continua o lote', async () => {
    client.search.mockResolvedValue([1, 2, 3, 4, 5, 6]);
    client.fetchOne.mockImplementation(async (uid: string) => ({
      uid: Number(uid),
      source: Buffer.from('reply'),
    }));
    jest
      .mocked(eventEmitter.emitAsync)
      .mockRejectedValueOnce(new Error('synthetic-private'))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([undefined])
      .mockResolvedValueOnce(['ignored'])
      .mockResolvedValueOnce(['duplicate'])
      .mockResolvedValueOnce(['created']);
    await service.pollInbox();
    expect(client.messageFlagsAdd.mock.calls.map(([uid]) => uid)).toEqual([
      '4',
      '5',
      '6',
    ]);
    expect(errors.mock.calls.flat().join(' ')).not.toContain(
      'synthetic-private',
    );
  });

  it('descarta mensagem sem remetente sem emitir evento', async () => {
    (simpleParser as jest.Mock).mockResolvedValueOnce({});
    await service.pollInbox();
    expect(eventEmitter.emitAsync).not.toHaveBeenCalled();
    expect(client.messageFlagsAdd).toHaveBeenCalledTimes(1);
  });

  it('sem UIDVALIDITY não tenta importar nem marca a mensagem', async () => {
    client.mailbox.uidValidity = BigInt(0);
    await service.pollInbox();
    expect(eventEmitter.emitAsync).not.toHaveBeenCalled();
    expect(client.messageFlagsAdd).not.toHaveBeenCalled();
  });
});
