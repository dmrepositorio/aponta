import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PERMISSIONS_KEY } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { TicketGithubLinksController } from './ticket-github-links.controller';
import { TicketGithubLinksService } from './ticket-github-links.service';

const staff = { id: 'tech', role: 'AGENT' } as const;
const repository = 'dmrepositorio/aponta';
const valid = { url: 'https://github.com/dmrepositorio/aponta/issues/42' };
const link = { id: 'link', repository, kind: 'ISSUE', number: 42 };
const desk = { listedGroupsOnly: false, agents: [], agentGroups: [] };

function setup(repos?: string) {
  const context = {
    serviceDeskId: 'desk',
    commercialOrganization: { id: 'org', acronym: 'abc' },
    technicalDeliveries: [] as object[],
  };
  const db = {
    user: {
      findUnique: jest.fn().mockResolvedValue({ ...staff, active: true }),
    },
    ticketGithubIssueAttempt: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    ticket: {
      findUnique: jest.fn().mockResolvedValue(context),
      findFirst: jest.fn().mockResolvedValue({ serviceDesk: desk }),
    },
    ticketGithubLink: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([link]),
      create: jest.fn().mockResolvedValue(link),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn().mockImplementation((run) => run(db)),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
  const flags = { isEnabled: jest.fn().mockReturnValue(true) };
  const scope = {
    ticketWhere: jest.fn().mockResolvedValue({ agentId: 'tech' }),
  };
  const access = {
    resolve: jest.fn().mockResolvedValue({ scope: 'ASSIGNED' }),
  };
  const config = {
    get: jest.fn((name: string) =>
      name === 'GITHUB_LINK_REPOSITORIES' ? repos : undefined,
    ),
  };
  const publisher = { available: () => false, verifyIssue: jest.fn() };
  const destinations = {
    privateIssueRepositories: jest.fn().mockResolvedValue([]),
    available: () => true,
    resolve: jest.fn().mockResolvedValue({
      owner: 'dmrepositorio',
      repository: 'snk-java-abc',
    }),
  };
  const permissions = { hasPermission: jest.fn().mockResolvedValue(true) };
  const service = new TicketGithubLinksService(
    db as never,
    flags as never,
    scope as never,
    access as never,
    config as never,
    publisher as never,
    destinations as never,
    permissions as never,
  );
  return {
    service,
    db,
    flags,
    scope,
    config,
    context,
    publisher,
    destinations,
    permissions,
  };
}

it('exige sessão JWT e permissão de GitHub na classe inteira', () => {
  expect(
    Reflect.getMetadata(GUARDS_METADATA, TicketGithubLinksController),
  ).toEqual([JwtAuthGuard, PermissionsGuard]);
  expect(
    Reflect.getMetadata(PERMISSIONS_KEY, TicketGithubLinksController),
  ).toEqual(['MANAGE_JIRA_GITHUB_ISSUES']);
});

it('registra a flag e bloqueia o recurso desativado', async () => {
  expect(FEATURE_FLAGS).toContainEqual(
    expect.objectContaining({
      key: 'github-chamado',
      defaultValue: true,
      owner: 'alfredo',
      removeBy: '2027-03-31',
    }),
  );
  const { service, flags, db } = setup();
  flags.isEnabled.mockReturnValue(false);
  await expect(service.read('t', staff)).rejects.toThrow(NotFoundException);
  await expect(service.create('t', valid, staff)).rejects.toThrow(
    NotFoundException,
  );
  await expect(service.remove('t', 'l', staff)).rejects.toThrow(
    NotFoundException,
  );
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});

it.each(['CLIENT', 'CLIENT_MASTER'] as const)(
  'recusa %s até com permissão atribuída',
  async (role) => {
    const { service, db } = setup();
    const user = { id: 'client', role };
    await expect(service.read('t', user)).rejects.toThrow(ForbiddenException);
    await expect(service.create('t', valid, user)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.remove('t', 'l', user)).rejects.toThrow(
      ForbiddenException,
    );
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  },
);

it('exige escopo e seção GITHUB habilitada em todas as operações', async () => {
  const { service, db } = setup();
  db.ticket.findFirst.mockResolvedValue(null);
  await expect(service.read('t', staff)).rejects.toThrow(NotFoundException);
  await expect(service.create('t', valid, staff)).rejects.toThrow(
    NotFoundException,
  );
  await expect(service.remove('t', 'l', staff)).rejects.toThrow(
    NotFoundException,
  );
  expect(db.ticket.findFirst).toHaveBeenCalledTimes(3);
  for (const [args] of db.ticket.findFirst.mock.calls)
    expect(args.where).toMatchObject({
      id: 't',
      AND: [{ agentId: 'tech' }],
      serviceDesk: {
        ticketSections: { some: { key: 'GITHUB', enabled: true } },
      },
    });
  expect(db.ticketGithubLink.findMany).not.toHaveBeenCalled();
});

it('permite apenas leitura quando a mesa exige vínculo e o agente não pertence aos grupos', async () => {
  const { service, db } = setup();
  db.ticket.findFirst.mockResolvedValue({
    serviceDesk: { ...desk, listedGroupsOnly: true },
  });
  await expect(service.read('t', staff)).resolves.toEqual({
    canManage: false,
    canCreate: false,
    requiresDelivery: false,
    issueDestinations: [],
    pendingIssues: [],
    uncertainIssues: [],
    repositories: [repository],
    links: [link],
  });
  await expect(service.create('t', valid, staff)).rejects.toThrow(
    ForbiddenException,
  );
  await expect(service.remove('t', 'l', staff)).rejects.toThrow(
    ForbiddenException,
  );
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  expect(db.ticketGithubLink.deleteMany).not.toHaveBeenCalled();
});

it('aceita membro de grupo e limita a leitura à lista normalizada sem revelar outros repositórios', async () => {
  const { service, db, config } = setup(
    ' DMRepositorio/Aponta, DM/Portal,dm/portal,../x,bad ',
  );
  db.ticket.findFirst.mockResolvedValue({
    serviceDesk: {
      ...desk,
      listedGroupsOnly: true,
      agentGroups: [{ members: [{ id: 'tech' }] }],
    },
  });
  const repositories = [repository, 'dm/portal'];
  await expect(service.read('t', staff)).resolves.toEqual({
    canManage: true,
    canCreate: false,
    requiresDelivery: false,
    issueDestinations: [],
    pendingIssues: [],
    uncertainIssues: [],
    repositories,
    links: [link],
  });
  expect(config.get).toHaveBeenCalledWith('GITHUB_LINK_REPOSITORIES');
  expect(db.ticketGithubLink.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        ticketId: 't',
        repository: { in: repositories },
        OR: [{ deliveryId: null }, { delivery: { organizationId: 'org' } }],
      },
      select: {
        id: true,
        repository: true,
        kind: true,
        number: true,
        deliveryId: true,
      },
    }),
  );
});

it.each([
  ['issues', 'ISSUE'],
  ['pull', 'PULL_REQUEST'],
])('armazena só os componentes de %s', async (path, kind) => {
  const { service, db } = setup();
  await service.create(
    't',
    {
      url: `https://GITHUB.COM/DmRepositorio/Aponta/${path}/42?foo=secret#comment`,
    },
    staff,
  );
  expect(db.ticketGithubLink.create).toHaveBeenCalledWith({
    data: { ticketId: 't', repository, number: 42, kind },
    select: {
      id: true,
      repository: true,
      kind: true,
      number: true,
      deliveryId: true,
    },
  });
});

it.each([
  null,
  {},
  { url: 5 },
  { ...valid, token: 'x' },
  ...[
    'https://github.com.evil.test/dmrepositorio/aponta/issues/1',
    'https://github.com@evil.test/dmrepositorio/aponta/issues/1',
    'https://user:pw@github.com/dmrepositorio/aponta/issues/1',
    'https://github.com:443/dmrepositorio/aponta/issues/1',
    'http://github.com/dmrepositorio/aponta/issues/1',
    'https://github.com/other/aponta/issues/1',
    'https://github.com/other/../dmrepositorio/aponta/issues/1',
    'https://github.com/dmrepositorio/aponta/issues/%31',
    'https://github.com/dmrepositorio/aponta/pulls/1',
    'https://github.com/dmrepositorio/aponta/issues/1/files',
    'https://github.com/dmrepositorio/aponta/issues/0',
    'https://github.com/dmrepositorio/aponta/issues/2147483648',
    'https://github.com/dmrepositorio/aponta/issues/1.5',
    'https://github.com/dmrepositorio/aponta/issues/1\nforjado',
  ].map((url) => ({ url })),
])('rejeita entrada ou destino inválido antes de gravar %#', async (body) => {
  const { service, db } = setup();
  await expect(service.create('t', body, staff)).rejects.toThrow(
    BadRequestException,
  );
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});

it('configuração vazia não libera o repositório padrão', async () => {
  const { service } = setup('');
  await expect(service.create('t', valid, staff)).rejects.toThrow(
    BadRequestException,
  );
});

it('converte conflito de unicidade em 409', async () => {
  const { service, db } = setup();
  db.ticketGithubLink.create.mockRejectedValue({ code: 'P2002' });
  await expect(service.create('t', valid, staff)).rejects.toThrow(
    ConflictException,
  );
});

it('desvincula pelo chamado, repositórios e id juntos e não confirma uma remoção inexistente', async () => {
  const { service, db } = setup();
  await service.remove('t', 'l', staff);
  expect(db.ticketGithubLink.deleteMany).toHaveBeenCalledWith({
    where: {
      ticketId: 't',
      repository: { in: [repository] },
      id: 'l',
      OR: [{ deliveryId: null }, { delivery: { organizationId: 'org' } }],
    },
  });
  db.ticketGithubLink.deleteMany.mockResolvedValue({ count: 0 });
  await expect(service.remove('t', 'l', staff)).rejects.toThrow(
    NotFoundException,
  );
});

const destination = 'dmrepositorio/snk-java-abc';
const technicalLink = {
  url: 'https://github.com/' + destination + '/issues/42',
  deliveryId: 'd',
};
function technical() {
  const fixture = setup(destination + ',' + repository);
  const delivery = {
    id: 'd',
    typeName: 'Java',
    organizationId: 'org',
    repositoryName: 'snk-java-abc',
    specialty: null,
    typeId: 'java',
    type: { active: true, prefix: 'snk-java', aliases: [] },
    githubOwner: 'dmrepositorio',
    githubRepository: 'snk-java-abc',
  };
  fixture.context.technicalDeliveries.push(delivery);
  return { ...fixture, delivery };
}
it('exige entrega para issue mesmo quando a URL está na lista e preserva o PR avulso', async () => {
  const { service, db } = technical();
  await expect(service.create('t', valid, staff)).rejects.toMatchObject({
    status: 400,
  });
  await service.create(
    't',
    { url: valid.url.replace('/issues/', '/pull/') },
    staff,
  );
  expect(db.ticketGithubLink.create).toHaveBeenCalledTimes(1);
});
it('oferece só destinos configurados do cliente e da lista e valida a issue antes de gravar', async () => {
  const { context, service, delivery, publisher, db } = technical();
  context.technicalDeliveries.push(
    { ...delivery, id: 'foreign', organizationId: 'other' },
    { ...delivery, id: 'wrong', githubRepository: 'snk-java-outro' },
    { ...delivery, id: 'excluded', githubRepository: 'snk-java-fiscal-abc' },
  );
  await expect(service.read('t', staff)).resolves.toMatchObject({
    requiresDelivery: true,
    issueDestinations: [
      { deliveryId: 'd', repository: destination, typeName: 'Java' },
    ],
  });
  await service.create('t', technicalLink, staff);
  expect(publisher.verifyIssue).toHaveBeenCalledWith(destination, 42);
  expect(db.ticketGithubLink.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        ticketId: 't',
        deliveryId: 'd',
        repository: destination,
        number: 42,
        kind: 'ISSUE',
      },
    }),
  );
});
it.each([
  { ...valid, deliveryId: 'd' },
  { ...technicalLink, deliveryId: 'other' },
  { url: technicalLink.url.replace('issues', 'pull'), deliveryId: 'd' },
])('recusa outra entrega ou destino %#', async (body) => {
  const { service, db, publisher } = technical();
  await expect(service.create('t', body, staff)).rejects.toThrow();
  expect(publisher.verifyIssue).not.toHaveBeenCalled();
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});
it.each(['destino', 'mesa', 'permissão', 'cliente'])(
  'recusa troca de %s durante consulta',
  async (field) => {
    const { service, db, publisher, delivery, context, permissions } =
      technical();
    publisher.verifyIssue.mockImplementation(() => {
      if (field === 'destino') delivery.githubRepository = 'snk-java-outro';
      if (field === 'mesa') context.serviceDeskId = 'other';
      if (field === 'cliente') context.commercialOrganization.id = 'other';
      if (field === 'permissão')
        permissions.hasPermission.mockResolvedValue(false);
    });
    await expect(service.create('t', technicalLink, staff)).rejects.toThrow();
    expect(publisher.verifyIssue).toHaveBeenCalled();
    expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  },
);
it('interrompe antes de buscar issue de destino obsoleto', async () => {
  const { service, db, destinations, publisher } = technical();
  destinations.resolve.mockResolvedValue({ repository: null, stale: true });
  await expect(service.create('t', technicalLink, staff)).rejects.toMatchObject(
    { status: 409 },
  );
  expect(publisher.verifyIssue).not.toHaveBeenCalled();
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});

it('reabre pendência técnica visível e registra a primeira associação sem reabrir ao desvincular', async () => {
  const { service, db } = technical();
  const pending = { deliveryId: 'd', repository: destination, number: 42 };
  db.ticketGithubIssueAttempt.findMany.mockResolvedValue([pending]);
  await expect(service.read('t', staff)).resolves.toMatchObject({
    pendingIssues: [pending],
  });
  expect(db.ticketGithubIssueAttempt.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        ticketId: 't',
        linkedAt: null,
        rejected: false,
        number: { not: null },
        OR: [{ deliveryId: 'd', repository: destination }],
      }),
    }),
  );
  await service.create('t', technicalLink, staff);
  const pendingWrites = () =>
    db.$queryRaw.mock.calls.filter(([sql]) =>
      sql.join('').includes('UPDATE "TicketGithubIssueAttempt"'),
    );
  expect(pendingWrites()).toHaveLength(1);
  const [sql, ...values] = pendingWrites()[0];
  expect(values).toEqual(['t', destination, 42]);
  expect(sql.join('')).toContain('"linkedAt" IS NULL');
  expect(sql.join('')).toContain('SET "linkedAt" = CURRENT_TIMESTAMP');
  expect(sql.join('')).toContain('RETURNING "deliveryId"');
  await service.remove('t', 'l', staff);
  expect(pendingWrites()).toHaveLength(1);
});
it('não reatribui número reservado em outra entrega do mesmo repositório', async () => {
  const { service, db } = technical();
  db.$queryRaw
    .mockResolvedValueOnce([{ id: 't' }])
    .mockResolvedValueOnce([{ deliveryId: 'other' }]);
  await expect(service.create('t', technicalLink, staff)).rejects.toMatchObject(
    { status: 409 },
  );
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});
it('duas retomadas da mesma entrega retornam o primeiro vínculo', async () => {
  const { service, db } = technical();
  const existing = { ...link, repository: destination, deliveryId: 'd' };
  db.ticketGithubLink.findFirst.mockResolvedValue(existing);
  await expect(service.create('t', technicalLink, staff)).resolves.toEqual(
    existing,
  );
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});
