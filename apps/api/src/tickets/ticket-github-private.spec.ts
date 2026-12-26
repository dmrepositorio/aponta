import { generateKeyPairSync } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { GithubDestinations } from './github-destinations';
import { TicketGithubLinksService } from './ticket-github-links.service';

import { TicketGithubIssuesService } from './ticket-github-issues.service';
const owner = 'dmrepositorio';
const repoName = 'snk-java-abc';
const repository = owner + '/' + repoName;
const actor = { id: 'tech', role: 'AGENT' } as const;
const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ format: 'pem', type: 'pkcs8' })
  .toString();
const candidate = {
  name: repoName,
  owner: { login: owner },
  private: true,
  visibility: 'private',
  archived: false,
  disabled: false,
  has_issues: true,
  is_template: false,
};
function fixture(globalList = '') {
  const delivery = {
    id: 'd',
    typeName: 'Java',
    typeId: 'java',
    organizationId: 'org',
    type: { active: true, prefix: 'snk-java', aliases: [] },
    repositoryName: repoName,
    githubOwner: owner,
    githubRepository: repoName,
    specialty: null as string | null,
  };
  const ticket = {
    serviceDeskId: 'desk',
    commercialOrganization: { id: 'org', acronym: 'abc' },
    technicalDeliveries: [delivery],
  };
  const db = {
    ticket: {
      findUnique: jest.fn().mockResolvedValue(ticket),
      findFirst: jest
        .fn()
        .mockResolvedValue({ serviceDesk: { listedGroupsOnly: false } }),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({ ...actor, active: true }),
    },
    ticketGithubLink: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation(({ data }) => data),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(1),
    $transaction: jest.fn().mockImplementation((run) => run(db)),
    ticketGithubIssueAttempt: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const flags = { isEnabled: jest.fn((_key: string) => true) };
  const config = new ConfigService({
    GITHUB_APP_ID: '1',
    GITHUB_APP_INSTALLATION_ID: '42',
    GITHUB_APP_PRIVATE_KEY: privateKey,
    GITHUB_DESTINATION_OWNER: owner,
    GITHUB_LINK_REPOSITORIES: globalList,
  });
  const github = new GithubDestinations(config, flags as never);
  const permissions = { hasPermission: jest.fn().mockResolvedValue(true) };
  const publish = jest.fn().mockResolvedValue(42);
  const publisher = {
    available: () => true,
    verifyIssue: jest.fn(),
    prepare: jest.fn().mockResolvedValue(publish),
  };
  const service = new TicketGithubLinksService(
    db as never,
    flags as never,
    { ticketWhere: async () => ({}) } as never,
    {} as never,
    config,
    publisher as never,
    github,
    permissions as never,
  );
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('offline'));
  function list(...repositories: object[]) {
    request
      .mockResolvedValueOnce(
        Response.json({
          id: 42,
          app_id: 1,
          account: { login: owner, type: 'Organization' },
          suspended_at: null,
        }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { token: 'opaque', permissions: { metadata: 'read' } },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({ total_count: repositories.length, repositories }),
      );
  }
  const issues = new TicketGithubIssuesService(
    db as never,
    service,
    publisher as never,
    permissions as never,
    flags as never,
  );
  return {
    service,
    db,
    flags,
    delivery,
    ticket,
    permissions,
    request,
    list,
    issues,
    publish,
    publisher,
  };
}
afterEach(() => jest.restoreAllMocks());

it('autoriza privados vinculados apenas como destinos de issues, em uma consulta por instalação', async () => {
  const { service, db, ticket, delivery, list, request } = fixture();
  const second = 'snk-java-fiscal-abc';
  ticket.technicalDeliveries.push({
    ...delivery,
    id: 'd2',
    specialty: 'fiscal',
    repositoryName: second,
    githubRepository: second,
  });
  list(candidate, { ...candidate, name: second });
  await expect(service.read('t', actor)).resolves.toMatchObject({
    repositories: [],
    canCreate: true,
    requiresDelivery: true,
    issueDestinations: [
      { deliveryId: 'd', repository, typeName: 'Java' },
      { deliveryId: 'd2', repository: owner + '/' + second, typeName: 'Java' },
    ],
  });
  expect(request).toHaveBeenCalledTimes(3);
  const links = db.ticketGithubLink.findMany.mock.calls[0][0].where;
  expect(links.ticketId).toBe('t');
  expect(links.OR).toContainEqual(
    expect.objectContaining({ kind: 'ISSUE', deliveryId: 'd', repository }),
  );
  const pending = db.ticketGithubIssueAttempt.findMany.mock.calls.find(
    ([args]) => args.where.number !== null,
  );
  expect(pending?.[0].where.OR).toContainEqual({
    deliveryId: 'd',
    repository,
    organizationId: 'org',
    serviceDeskId: 'desk',
  });
});
it.each([
  { private: false },
  { visibility: 'internal' },
  { visibility: undefined },
  { private: undefined },
  { archived: true },
  { has_issues: false },
  { has_issues: undefined },
  { disabled: true },
  { disabled: undefined },
  { is_template: true },
  { name: 'snk-java-other' },
])('nega privado incompatível ou sem evidência %#', async (update) => {
  const { service, list, db } = fixture();
  list({ ...candidate, ...update });
  await expect(service.read('t', actor)).resolves.toMatchObject({
    canCreate: false,
    repositories: [],
    issueDestinations: [],
    pendingIssues: [],
    uncertainIssues: [],
  });
  expect(db.ticketGithubIssueAttempt.findMany).not.toHaveBeenCalled();
});
it.each(['outro cliente', 'outro chamado', 'inativo', 'permissão', 'flag'])(
  'nega ao mudar %s',
  async (change) => {
    const { ticket, delivery, permissions, flags, list, service } = fixture();
    if (change === 'outro cliente') ticket.commercialOrganization.id = 'outro';
    if (change === 'outro chamado') ticket.technicalDeliveries = [];
    if (change === 'inativo') delivery.type.active = false;
    if (change === 'permissão')
      permissions.hasPermission.mockResolvedValue(false);
    if (change === 'flag')
      flags.isEnabled.mockImplementation(
        (key) => key !== 'github-issues-por-entrega',
      );
    list(candidate);
    await expect(service.read('t', actor)).resolves.toMatchObject({
      canCreate: false,
      issueDestinations: [],
    });
  },
);
it('mantém a lista global sem liberar entrega privada quando a instalação falha ou é ambígua', async () => {
  const { service, list } = fixture(owner + '/aponta');
  list(candidate, candidate);
  for (let attempt = 0; attempt < 2; attempt++)
    await expect(service.read('t', actor)).resolves.toMatchObject({
      canCreate: false,
      repositories: [owner + '/aponta'],
      issueDestinations: [],
    });
});
it('registra a autorização opcional desligada por padrão', () => {
  expect(FEATURE_FLAGS).toContainEqual(
    expect.objectContaining({
      key: 'github-issues-por-entrega',
      owner: 'alfredo',
      removeBy: '2027-03-31',
      defaultValue: false,
    }),
  );
});

const requestId = 'a2588f6c-330a-4d81-ae08-18b8a866caa3';
const technical = { deliveryId: 'd', repository };
const manual = {
  deliveryId: 'd',
  url: 'https://github.com/' + repository + '/issues/42',
};
const input = {
  ...technical,
  requestId,
  confirmed: true,
  title: 'Revisão',
  body: 'Exemplo',
};
it('cria no destino privado e associa sem inserir o repositório nos avulsos', async () => {
  const { issues, publish, list, db } = fixture();
  list(candidate);
  list(candidate);
  list(candidate);
  await expect(issues.create('t', input, actor)).resolves.toEqual({
    number: 42,
    linked: true,
  });
  expect(publish).toHaveBeenCalledTimes(1);
  expect(db.ticketGithubLink.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { ...technical, kind: 'ISSUE', ticketId: 't', number: 42 },
    }),
  );
});
it('recusa mudança de cliente durante o preparo, antes da reserva ou transmissão', async () => {
  const { issues, publisher, publish, list, db, ticket } = fixture();
  list(candidate);
  list(candidate);
  publisher.prepare.mockImplementation(() => {
    ticket.commercialOrganization.id = 'other';
    return publish;
  });
  await expect(issues.create('t', input, actor)).rejects.toMatchObject({
    status: 409,
  });
  expect(publisher.prepare).toHaveBeenCalledTimes(1);
  expect(publish).not.toHaveBeenCalled();
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('vincula por URL e limita a remoção à entrega autorizada e ao tipo issue', async () => {
  const { service, list, db, publisher } = fixture();
  list(candidate);
  list(candidate);
  await expect(service.create('t', manual, actor)).resolves.toMatchObject({
    ...technical,
    number: 42,
  });
  expect(publisher.verifyIssue).toHaveBeenCalledWith(repository, 42);
  await service.remove('t', 'l', actor);
  const where = db.ticketGithubLink.deleteMany.mock.calls[0][0].where;
  expect(where).toMatchObject({ ticketId: 't', id: 'l' });
  expect(where.OR).toContainEqual(
    expect.objectContaining({ ...technical, kind: 'ISSUE' }),
  );
});
it.each([
  { url: manual.url },
  { ...manual, deliveryId: 'outro' },
  { ...manual, url: manual.url.replace('abc', 'xyz') },
  { url: manual.url.replace('issues', 'pull') },
  { ...manual, url: manual.url.replace('issues', 'pull') },
])('nega avulso, PR e entrega adulterada %#', async (body) => {
  const { service, list, db, publisher } = fixture();
  list(candidate);
  await expect(service.create('t', body, actor)).rejects.toThrow();
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  expect(publisher.verifyIssue).not.toHaveBeenCalled();
});
it.each(['permissão', 'cliente', 'flag'])(
  'recusa mudança de %s durante a verificação da issue',
  async (change) => {
    const { service, list, db, publisher, permissions, ticket, flags } =
      fixture();
    list(candidate);
    publisher.verifyIssue.mockImplementation(() => {
      if (change === 'permissão')
        permissions.hasPermission.mockResolvedValue(false);
      if (change === 'cliente') ticket.commercialOrganization.id = 'other';
      if (change === 'flag')
        flags.isEnabled.mockImplementation(
          (key) => key !== 'github-issues-por-entrega',
        );
    });
    await expect(service.create('t', manual, actor)).rejects.toThrow();
    expect(publisher.verifyIssue).toHaveBeenCalledTimes(1);
    expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  },
);
it('não associa uma pendência de outra mesa', async () => {
  const { service, list, db } = fixture();
  list(candidate);
  db.$queryRaw
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      { deliveryId: 'd', organizationId: 'org', serviceDeskId: 'other' },
    ]);
  await expect(service.create('t', manual, actor)).rejects.toMatchObject({
    status: 409,
  });
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});
it('recupera o resultado perdido confirmando a issue sem novo envio', async () => {
  const { service, list, db, publish, publisher } = fixture();
  list(candidate);
  db.ticketGithubIssueAttempt.findMany.mockResolvedValue([
    { requestId, ...technical },
  ]);
  await expect(
    service.reconcile(
      't',
      { requestId, confirmed: true, url: manual.url },
      actor,
    ),
  ).resolves.toEqual({ number: 42, linked: true });
  expect(publisher.verifyIssue).toHaveBeenCalledWith(repository, 42);
  expect(publish).not.toHaveBeenCalled();
});
it('não repete publicação nem expõe o número reservado depois da troca de mesa', async () => {
  const { issues, list, db, publish } = fixture();
  list(candidate);
  list(candidate);
  list(candidate);
  db.ticketGithubLink.create.mockRejectedValueOnce(new Error('falha local'));
  await expect(issues.create('t', input, actor)).resolves.toEqual({
    number: 42,
    linked: false,
  });
  const previous = {
    ...technical,
    number: 42,
    requestId,
    ticketId: 't',
    actorId: actor.id,
    organizationId: 'org',
    serviceDeskId: 'desk',
    contentHash: db.$executeRaw.mock.calls[0].at(-1),
  };
  db.ticketGithubIssueAttempt.findUnique.mockResolvedValue(previous);
  list(candidate);
  list(candidate);
  await expect(issues.create('t', input, actor)).resolves.toEqual({
    number: 42,
    linked: false,
  });
  db.ticketGithubIssueAttempt.findUnique.mockResolvedValue({
    ...previous,
    serviceDeskId: 'other',
  });
  list(candidate);
  list(candidate);
  await expect(issues.create('t', input, actor)).rejects.toMatchObject({
    status: 409,
  });
  expect(publish).toHaveBeenCalledTimes(1);
});
