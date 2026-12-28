import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { ImapService } from './imap.service';

jest.mock('imapflow', () => ({ ImapFlow: jest.fn() }));
jest.mock('mailparser', () => ({ simpleParser: jest.fn() }));

// Issue #929: marcar como lida durante o FETCH trava o ImapFlow, e a mesma instância não reconecta.
describe('ImapService: lote com várias mensagens', () => {
  const emit = jest.fn();
  const env: Record<string, unknown> = {
    IMAP_ENABLED: 'true',
    IMAP_HOST: 'imap.example.com',
    IMAP_USER: 'user',
    IMAP_PASS: 'pass',
  };
  let commandsDuringFetch: string[];

  function fakeClient(uids: number[]) {
    let fetching = false;
    return {
      usable: true,
      connect: jest.fn().mockResolvedValue(undefined),
      logout: jest.fn().mockResolvedValue(undefined),
      getMailboxLock: jest.fn().mockResolvedValue({ release: jest.fn() }),
      fetch: async function* () {
        fetching = true;
        for (const uid of uids) yield { uid, source: Buffer.from(`${uid}`) };
        fetching = false;
      },
      messageFlagsAdd: jest.fn(async (uid: string) => {
        if (fetching) commandsDuringFetch.push(uid);
      }),
    };
  }

  const service = () =>
    new ImapService(
      { get: (key: string) => env[key] } as never,
      { emit } as never,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    commandsDuringFetch = [];
    (simpleParser as jest.Mock).mockImplementation(async (source: Buffer) => ({
      subject: `mensagem ${source.toString()}`,
      text: 'texto',
      from: { value: [{ address: 'cliente@example.com' }] },
    }));
  });

  it.each([[[1, 2]], [[2, 1]]])(
    'na ordem %j entrega cada mensagem uma vez e só marca como lida depois do FETCH',
    async (uids) => {
      const client = fakeClient(uids);
      (ImapFlow as unknown as jest.Mock).mockImplementation(() => client);

      await service().pollInbox();

      expect(emit.mock.calls.map(([, mail]) => mail.subject)).toEqual(
        uids.map((uid) => `mensagem ${uid}`),
      );
      expect(client.messageFlagsAdd).toHaveBeenCalledTimes(2);
      expect(commandsDuringFetch).toEqual([]);
    },
  );

  it('abre uma conexão nova a cada ciclo', async () => {
    (ImapFlow as unknown as jest.Mock).mockImplementation(() => fakeClient([]));
    const poller = service();
    (ImapFlow as unknown as jest.Mock).mockClear();

    await poller.pollInbox();
    await poller.pollInbox();

    expect(ImapFlow).toHaveBeenCalledTimes(2);
  });
});
