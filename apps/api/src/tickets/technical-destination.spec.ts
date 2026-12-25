import { generateKeyPairSync } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { GithubDestinations } from './github-destinations';
import { TechnicalDeliveriesService } from './technical-deliveries.service';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ format: 'pem', type: 'pkcs8' })
  .toString();
const user = { role: 'AGENT', id: 'agent' } as const;
const owner = 'dmrepositorio',
  name = 'snk-java-abc';
const repository = (repo = name) => ({
  owner: { login: owner },
  name: repo,
  archived: false,
});
const permissions = { metadata: 'read', organization_projects: 'read' };
const installation = {
  id: 42,
  app_id: 1,
  account: { login: owner, type: 'Organization' },
  suspended_at: null,
};
const project = {
  owner: { __typename: 'Organization', login: owner },
  number: 12,
  title: 'ABC',
  closed: false,
};
function projects(
  nodes: (typeof project)[],
  cursor: string | null = null,
  repo = name,
) {
  return {
    ['data']: {
      repository: {
        name: repo,
        isArchived: false,
        owner: { login: owner },
        projectsV2: {
          nodes,
          pageInfo: { endCursor: cursor, hasNextPage: !!cursor },
        },
      },
    },
  };
}
function setup(settings: Record<string, string> = {}) {
  const config = new ConfigService({
    GITHUB_APP_ID: '1',
    GITHUB_APP_INSTALLATION_ID: '42',
    GITHUB_APP_PRIVATE_KEY: privateKey,
    GITHUB_DESTINATION_OWNER: owner,
    GITHUB_DESTINATION_DEFAULT_PROJECTS: '{}',
    ...settings,
  });
  const flags = { isEnabled: jest.fn(() => true) };
  const github = new GithubDestinations(config, flags as never);
  const delivery = {
    repositoryName: name,
    type: { prefix: 'snk-java', aliases: ['legacy'], active: true },
    specialty: null,
    githubOwner: null,
    githubRepository: null,
    githubProjectNumber: null,
    githubProjectTitle: null,
  };
  const db = {
    ticket: {
      findUnique: jest.fn().mockResolvedValue({
        commercialOrganization: { id: 'client', acronym: 'abc' },
      }),
    },
    ticketTechnicalDelivery: {
      findFirst: jest.fn().mockResolvedValue(delivery),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'd',
          typeName: 'Java',
          repositoryName: name,
          githubOwner: owner,
          githubRepository: name,
          githubProjectNumber: 12,
          githubProjectTitle: 'ABC',
        },
      ]),
    },
    developmentType: { findMany: jest.fn().mockResolvedValue([]) },
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const access = {
    management: jest.fn().mockResolvedValue(true),
    write: jest.fn().mockImplementation((ticket, actor, fn) => fn(db)),
  };
  const service = new TechnicalDeliveriesService(
    db as never,
    access as never,
    github,
  );
  const run = (body: unknown = {}) => service.destination('t', 'd', body, user);
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('rede inesperada'));
  const reply = (payload: unknown, status = 200) =>
    request.mockResolvedValueOnce(Response.json(payload, { status }));
  function connect(
    repositories = [repository()],
    total_count = repositories.length,
  ) {
    reply(installation);
    reply({ token: 'opaque', permissions }, 201);
    reply({ total_count, repositories });
  }
  return { db, access, delivery, service, flags, run, request, reply, connect };
}
afterEach(() => jest.restoreAllMocks());
it('inicia desligado, não chama o GitHub com flag desligada ou configuração incompleta', async () => {
  expect(FEATURE_FLAGS).toContainEqual(
    expect.objectContaining({ key: 'github-destinos', defaultValue: false }),
  );
  const { flags, run, request } = setup();
  flags.isEnabled.mockReturnValue(false);
  await expect(run()).rejects.toMatchObject({ status: 503 });
  expect(request).not.toHaveBeenCalled();
});
it('oculta o destino salvo sem permissão de gestão ou flag', async () => {
  const { service, access, flags } = setup();
  const read = () => service.read('t', user);
  await expect(read()).resolves.toMatchObject({
    destinationsEnabled: true,
    deliveries: [
      {
        destination: {
          owner,
          repository: name,
          projectNumber: 12,
          projectTitle: 'ABC',
        },
      },
    ],
  });
  access.management.mockResolvedValue(false);
  await expect(read()).resolves.toMatchObject({
    destinationsEnabled: false,
    deliveries: [{ destination: null }],
  });
  access.management.mockResolvedValue(true);
  flags.isEnabled.mockReturnValue(false);
  expect(JSON.stringify(await read())).not.toContain('ABC');
});
it('recusa permissões insuficientes, escopo incorreto e nome congelado divergente antes da rede', async () => {
  const { run, request, db, access, delivery } = setup();
  access.management.mockResolvedValueOnce(false);
  await expect(run()).rejects.toMatchObject({ status: 403 });
  db.ticketTechnicalDelivery.findFirst.mockResolvedValueOnce(null);
  await expect(run()).rejects.toMatchObject({ status: 404 });
  expect(db.ticketTechnicalDelivery.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { ticketId: 't', id: 'd', organizationId: 'client' },
    }),
  );
  delivery.repositoryName = 'snk-java-other';
  await expect(run()).rejects.toMatchObject({ status: 409 });
  expect(request).not.toHaveBeenCalled();
});
it('pagina a instalação e os projetos vinculados, salva apenas o par único autorizado após a rede', async () => {
  const { run, connect, reply, request, db, access } = setup();
  const others = [
    repository('snk-java-other'),
    { ...repository('legacy-abc'), archived: true },
  ];
  connect(others, 3);
  reply({ total_count: 3, repositories: [repository()] });
  reply(
    projects(
      [
        { ...project, closed: true },
        { ...project, owner: { ...project.owner, login: 'other' } },
      ],
      'cursor',
    ),
  );
  reply(projects([project]));
  await expect(run()).resolves.toMatchObject({
    owner,
    repositories: [name],
    repository: name,
    projects: [{ number: 12, title: 'ABC' }],
    projectNumber: 12,
  });
  expect(request.mock.calls.map(([url]) => url)).toEqual(
    [
      '/app/installations/42',
      '/app/installations/42/access_tokens',
      '/installation/repositories?per_page=100&page=1',
      '/installation/repositories?per_page=100&page=2',
      '/graphql',
      '/graphql',
    ].map((path) => 'https://api.github.com' + path),
  );
  for (const [, options] of request.mock.calls)
    expect(options).toMatchObject({
      redirect: 'error',
      signal: expect.anything(),
    });
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    permissions,
  });
  expect(JSON.parse(String(request.mock.calls[5][1]?.body))).toMatchObject({
    variables: { owner, name, after: 'cursor' },
    query: expect.stringContaining('projectsV2'),
  });
  expect(access.write.mock.invocationCallOrder[0]).toBeGreaterThan(
    request.mock.invocationCallOrder[5],
  );
  expect(db.$executeRaw.mock.calls[0]).toEqual(
    expect.arrayContaining(['d', 't', owner, name, 12, 'ABC']),
  );
});
it('distingue lista vazia, ambiguidade e escolha explícita entre aliases; não aceita outro cliente ou projeto', async () => {
  const { run, connect, db, reply } = setup();
  connect([]);
  await expect(run()).resolves.toMatchObject({
    repositories: [],
    repository: null,
    projects: [],
    projectNumber: null,
  });
  const candidates = [repository(), repository('legacy-abc')];
  connect(candidates);
  await expect(run()).resolves.toMatchObject({
    repository: null,
    projectNumber: null,
  });
  connect(candidates);
  await expect(run({ repository: 'snk-java-other' })).rejects.toMatchObject({
    status: 400,
  });
  connect(candidates);
  reply(projects([project]));
  await expect(
    run({ repository: name, projectNumber: 7 }),
  ).rejects.toMatchObject({ status: 400 });
  connect(candidates);
  reply(projects([project, { ...project, number: 7 }]));
  await expect(run({ repository: name })).resolves.toMatchObject({
    projectNumber: null,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
  connect(candidates);
  reply(projects([project], null, 'legacy-abc'));
  await expect(
    run({ repository: 'legacy-abc', projectNumber: 12 }),
  ).resolves.toMatchObject({ repository: 'legacy-abc', projectNumber: 12 });
  expect(db.$executeRaw).toHaveBeenCalledTimes(1);
});
it('prioriza escolha válida, indica seleção obsoleta e só reaplica o padrão após escolha explícita', async () => {
  const { run, delivery, connect, reply, db } = setup({
    GITHUB_DESTINATION_DEFAULT_PROJECTS: JSON.stringify({ [name]: 7 }),
  });
  Object.assign(delivery, {
    githubOwner: owner,
    githubRepository: name,
    githubProjectNumber: 12,
    githubProjectTitle: 'ABC',
  });
  const alternative = { ...project, number: 7 };
  connect();
  reply(projects([project, alternative]));
  await expect(run()).resolves.toMatchObject({ projectNumber: 12 });
  db.$executeRaw.mockClear();
  connect();
  reply(projects([alternative]));
  await expect(run()).resolves.toMatchObject({
    stale: true,
    projectNumber: null,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
  connect();
  reply(projects([alternative, { ...project, number: 8 }]));
  await expect(run({ repository: name })).resolves.toMatchObject({
    projectNumber: 7,
  });
});
it('não persiste após mudança de configuração do tipo durante a consulta', async () => {
  const { run, db, connect, reply, delivery } = setup();
  connect();
  reply(projects([project]));
  db.ticketTechnicalDelivery.findFirst
    .mockResolvedValueOnce(delivery)
    .mockResolvedValueOnce({
      ...delivery,
      type: { ...delivery.type, active: false },
    });
  await expect(run()).rejects.toMatchObject({ status: 409 });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('recusa instalação alheia, token de escrita, falha GraphQL parcial, consulta negada e timeout', async () => {
  const { run, connect, reply, request, db } = setup();
  reply({ ...installation, account: { login: 'other', type: 'Organization' } });
  await expect(run()).rejects.toMatchObject({ status: 502 });
  expect(request).toHaveBeenCalledTimes(1);
  reply(installation);
  reply(
    { token: 'opaque', permissions: { ...permissions, issues: 'write' } },
    201,
  );
  await expect(run()).rejects.toMatchObject({ status: 502 });
  connect();
  reply({ ...projects([project]), errors: [{ message: 'denied' }] });
  await expect(run()).rejects.toMatchObject({ status: 502 });
  reply({}, 403);
  await expect(run()).rejects.toMatchObject({ status: 502 });
  request.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
  await expect(run()).rejects.toMatchObject({ status: 504 });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('recusa chave inválida sem rede', async () => {
  const { run, request } = setup({ GITHUB_APP_PRIVATE_KEY: 'invalid' });
  await expect(run()).rejects.toMatchObject({ status: 503 });
  expect(request).not.toHaveBeenCalled();
});
it('rejeita seleção incompleta e metadados vindos do navegador', async () => {
  const { run, request } = setup();
  for (const body of [
    { projectNumber: 1 },
    { repository: name, projectNumber: 0 },
    { owner, repository: name },
    { repository: name, acronym: 'other' },
  ]) {
    await expect(run(body)).rejects.toMatchObject({ status: 400 });
  }
  expect(request).not.toHaveBeenCalled();
});
it('sinaliza um repositório removido mesmo se restar uma alternativa única', async () => {
  const { run, delivery, connect, db } = setup();
  Object.assign(delivery, {
    githubOwner: owner,
    githubRepository: 'legacy-abc',
    githubProjectNumber: 12,
    githubProjectTitle: 'ABC',
  });
  connect();
  await expect(run()).resolves.toMatchObject({
    stale: true,
    repositories: [name],
    repository: null,
    projectNumber: null,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('falha de forma segura em resposta parcial, divergência de repositório e cursor repetido', async () => {
  const { run, connect, reply, db } = setup();
  connect();
  reply(projects([project], null, 'snk-java-other'));
  await expect(run()).rejects.toMatchObject({ status: 502 });
  connect();
  reply(projects([project], 'a'));
  reply(projects([{ ...project, number: 7 }], 'a'));
  await expect(run()).rejects.toMatchObject({ status: 502 });
  connect();
  reply(
    projects([
      { ...project, owner: { __typename: 'Organization', login: '' } },
    ]),
  );
  await expect(run()).rejects.toMatchObject({ status: 502 });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
