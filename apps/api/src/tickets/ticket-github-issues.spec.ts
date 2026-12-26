import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { TicketGithubIssuesService } from './ticket-github-issues.service';

const staff = { id: 'tech', role: 'AGENT' } as const;
const repository = 'dmrepositorio/aponta';
const requestId = '1b073826-81c4-4814-8b8f-5b15eaf80c62';
const input = {
  requestId,
  repository,
  title: 'Problema',
  body: 'Texto\nrevisado',
  confirmed: true,
};
function setup() {
  let inTransaction = false;
  const db = {
    user: {
      findUnique: jest.fn().mockResolvedValue({ ...staff, active: true }),
    },
    ticketGithubIssueAttempt: { findUnique: jest.fn().mockResolvedValue(null) },
    ticketGithubLink: { findFirst: jest.fn().mockResolvedValue(null) },
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const links = {
    verifyDestination: jest.fn().mockResolvedValue(null),
    recheckDestination: jest.fn(),
    read: jest.fn().mockResolvedValue({
      canManage: true,
      canCreate: true,
      repositories: [repository],
    }),
    write: jest.fn().mockImplementation(async (id, user, run) => {
      inTransaction = true;
      try {
        return await run(db, [repository]);
      } finally {
        inTransaction = false;
      }
    }),
    create: jest.fn().mockResolvedValue({ number: 42 }),
  };
  const flags = {
    isEnabled: jest.fn().mockReturnValue(true),
    isRbacPermissionOnly: () => true,
  };
  const permissions = { hasPermission: jest.fn().mockResolvedValue(true) };
  const publish = jest.fn().mockImplementation(async () => {
    expect(inTransaction).toBe(false);
    return 42;
  });
  const publisher = {
    prepare: jest.fn().mockResolvedValue(publish),
    available: () => true,
  };
  const service = new TicketGithubIssuesService(
    db as never,
    links as never,
    publisher as never,
    permissions as never,
    flags as never,
  );
  return { db, links, flags, permissions, publisher, publish, service };
}
it('desliga a criação por padrão, independentemente de vínculos', async () => {
  expect(FEATURE_FLAGS).toContainEqual(
    expect.objectContaining({
      key: 'github-criar-issue',
      defaultValue: false,
      owner: 'alfredo',
      removeBy: '2027-03-31',
    }),
  );
  const { flags, service, publisher } = setup();
  flags.isEnabled.mockReturnValue(false);
  await expect(service.create('t', input, staff)).rejects.toThrow(
    ServiceUnavailableException,
  );
  expect(publisher.prepare).not.toHaveBeenCalled();
});
it.each([
  { confirmed: false },
  { confirmed: 'true' },
  { title: ' ' },
  { body: '' },
  { title: 'a'.repeat(257) },
  { body: 'b'.repeat(10001) },
  { requestId: 'inválido' },
  { customerId: 'token' },
  { repository: 'other/repo' },
])('recusa conteúdo ou destino inválido %#', async (update) => {
  const { service, publisher } = setup();
  await expect(
    service.create('t', { ...input, ...update }, staff),
  ).rejects.toThrow(BadRequestException);
  expect(publisher.prepare).not.toHaveBeenCalled();
});
it('nega antes de pedir credencial quando a mesa proíbe a escrita', async () => {
  const { links, service, publisher } = setup();
  links.read.mockResolvedValue({
    canManage: false,
    repositories: [repository],
  });
  await expect(service.create('t', input, staff)).rejects.toThrow(
    ForbiddenException,
  );
  expect(publisher.prepare).not.toHaveBeenCalled();
});
it('revalida a permissão depois da obtenção de token', async () => {
  const { permissions, publisher, publish, service } = setup();
  publisher.prepare.mockImplementation(async () => {
    permissions.hasPermission.mockResolvedValue(false);
    return publish;
  });
  await expect(service.create('t', input, staff)).rejects.toThrow(
    ForbiddenException,
  );
  expect(publish).not.toHaveBeenCalled();
});
it('reserva a tentativa vinculada ao ator antes do POST, sem armazenar texto, e associa a issue', async () => {
  const { service, db, publish, links } = setup();
  await expect(service.create('t', input, staff)).resolves.toEqual({
    number: 42,
    linked: true,
  });
  expect(publish).toHaveBeenCalledWith(input.title, input.body);
  expect(db.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
    publish.mock.invocationCallOrder[0],
  );
  expect(db.$executeRaw.mock.calls[0]).toEqual(
    expect.arrayContaining([requestId, staff.id, 't', repository]),
  );
  expect(db.$executeRaw.mock.calls[0]).not.toContain(input.body);
  expect(links.create).toHaveBeenCalledWith(
    't',
    { url: 'https://github.com/dmrepositorio/aponta/issues/42' },
    staff,
  );
});
it('não repete publicação quando outra tentativa ganhou a reserva', async () => {
  const { db, service, publish } = setup();
  db.$executeRaw.mockResolvedValueOnce(0);
  await expect(service.create('t', input, staff)).rejects.toThrow(
    ConflictException,
  );
  expect(publish).not.toHaveBeenCalled();
});
it('não cria vínculo em caso de resposta incerta', async () => {
  const { service, links, publish } = setup();
  publish.mockRejectedValue(new GatewayTimeoutException());
  await expect(service.create('t', input, staff)).rejects.toThrow(
    GatewayTimeoutException,
  );
  expect(links.create).not.toHaveBeenCalled();
});
it('devolve o número criado mesmo se o vínculo falhar', async () => {
  const { service, links } = setup();
  links.create.mockRejectedValue(new Error());
  await expect(service.create('t', input, staff)).resolves.toEqual({
    number: 42,
    linked: false,
  });
});

it('reconsulta o resultado sem nova publicação e não revela o número a outro ator ou chamado', async () => {
  const { service, db, publish, publisher } = setup();
  await service.create('t', input, staff);
  const contentHash = db.$executeRaw.mock.calls[0].at(-1);
  const saved = {
    ticketId: 't',
    actorId: staff.id,
    requestId,
    repository,
    contentHash,
    number: 42,
    rejected: false,
  };
  db.ticketGithubIssueAttempt.findUnique.mockResolvedValue(saved);
  await expect(service.create('t', input, staff)).resolves.toEqual({
    number: 42,
    linked: false,
  });
  db.ticketGithubLink.findFirst.mockResolvedValue({ id: 'link' });
  await expect(service.create('t', input, staff)).resolves.toEqual({
    number: 42,
    linked: true,
  });
  await expect(service.create('other', input, staff)).rejects.toThrow(
    ConflictException,
  );
  await expect(
    service.create('t', input, { ...staff, id: 'other' }),
  ).rejects.toThrow(ConflictException);
  await expect(
    service.create('t', { ...input, body: 'Alterado' }, staff),
  ).rejects.toThrow(ConflictException);
  db.ticketGithubIssueAttempt.findUnique.mockResolvedValue({
    ...saved,
    number: null,
  });
  await expect(service.create('t', input, staff)).rejects.toThrow(
    ConflictException,
  );
  db.ticketGithubIssueAttempt.findUnique.mockResolvedValue({
    ...saved,
    number: null,
    rejected: true,
  });
  await expect(service.create('t', input, staff)).rejects.toThrow(
    'O GitHub recusou a publicação.',
  );
  expect(publisher.prepare).toHaveBeenCalledTimes(1);
  expect(publish).toHaveBeenCalledTimes(1);
});

it('reserva indisponível falha antes do POST, mas queda após o envio preserva o número', async () => {
  const { service, db, publish, links } = setup();
  db.$executeRaw.mockRejectedValueOnce(new Error());
  await expect(service.create('t', input, staff)).rejects.toThrow(
    'Integração com GitHub indisponível.',
  );
  expect(publish).not.toHaveBeenCalled();
  db.$executeRaw.mockResolvedValueOnce(1).mockRejectedValueOnce(new Error());
  links.create.mockRejectedValue(new Error());
  await expect(service.create('t', input, staff)).resolves.toEqual({
    number: 42,
    linked: false,
  });
  expect(publish).toHaveBeenCalledTimes(1);
});

const deliveryId = 'd';
const technicalInput = { ...input, deliveryId };
function techFixture() {
  const fixture = setup();
  fixture.links.read.mockResolvedValue({
    canManage: true,
    canCreate: true,
    repositories: [repository],
    requiresDelivery: true,
    issueDestinations: [{ deliveryId, repository, typeName: 'Java' }],
  });
  fixture.links.verifyDestination.mockResolvedValue({ organizationId: 'org' });
  return fixture;
}
it('exige entrega na criação técnica antes de reservar ou transmitir texto', async () => {
  const { service, publish, db } = techFixture();
  await expect(service.create('t', input, staff)).rejects.toMatchObject({
    status: 400,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
});
it('refaz validação sob o bloqueio depois do token e antes da publicação', async () => {
  const { service, links, publish, db, publisher } = techFixture();
  links.recheckDestination.mockRejectedValue(new ConflictException());
  await expect(
    service.create('t', technicalInput, staff),
  ).rejects.toMatchObject({ status: 409 });
  expect(links.verifyDestination).toHaveBeenCalledWith(
    't',
    repository,
    deliveryId,
    [repository],
  );
  expect(publisher.prepare).toHaveBeenCalledTimes(1);
  expect(db.$executeRaw).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
});
it('grava número antes da associação e protege o reenvio com outra entrega', async () => {
  const { service, db, links, publish } = techFixture();
  links.create.mockRejectedValueOnce(new Error('falha local'));
  await expect(service.create('t', technicalInput, staff)).resolves.toEqual({
    number: 42,
    linked: false,
  });
  expect(db.$executeRaw.mock.calls[0]).toContain(deliveryId);
  expect(db.$executeRaw.mock.calls[1]).toContain(42);
  expect(db.$executeRaw.mock.invocationCallOrder[1]).toBeLessThan(
    links.create.mock.invocationCallOrder[0],
  );
  expect(links.create).toHaveBeenCalledWith(
    't',
    { url: 'https://github.com/' + repository + '/issues/42', deliveryId },
    staff,
  );
  const contentHash = db.$executeRaw.mock.calls[0].at(-1);
  db.ticketGithubIssueAttempt.findUnique.mockResolvedValue({
    ticketId: 't',
    actorId: staff.id,
    requestId,
    repository,
    contentHash,
    deliveryId,
    number: 42,
    rejected: false,
  });
  await expect(service.create('t', technicalInput, staff)).resolves.toEqual({
    number: 42,
    linked: false,
  });
  await expect(
    service.create('t', { ...input, deliveryId: 'outro' }, staff),
  ).rejects.toMatchObject({ status: 409 });
  expect(publish).toHaveBeenCalledTimes(1);
});

it('marca incerteza explicitamente após timeout, mantendo a reserva original', async () => {
  const { service, db, publish, links } = techFixture();
  links.verifyDestination.mockResolvedValue({
    serviceDeskId: 'desk',
    organizationId: 'org',
  });
  publish.mockRejectedValue(new GatewayTimeoutException());
  await expect(service.create('t', technicalInput, staff)).rejects.toThrow(
    GatewayTimeoutException,
  );
  expect(db.$executeRaw.mock.calls[0]).toEqual(
    expect.arrayContaining(['org', 'desk', deliveryId]),
  );
  expect(db.$executeRaw.mock.calls[1][0].join('')).toContain('"uncertainAt"');
  expect(db.$executeRaw.mock.calls[1]).toContain(requestId);
  expect(publish).toHaveBeenCalledTimes(1);
});
it('marca incerteza se as duas gravações do número falharem', async () => {
  const { service, db, publish } = techFixture();
  db.$executeRaw
    .mockResolvedValueOnce(1)
    .mockRejectedValueOnce(new Error())
    .mockRejectedValueOnce(new Error());
  await service.create('t', technicalInput, staff);
  expect(db.$executeRaw.mock.calls).toHaveLength(4);
  expect(db.$executeRaw.mock.calls[3][0].join('')).toContain('"uncertainAt"');
  expect(publish).toHaveBeenCalledTimes(1);
});
