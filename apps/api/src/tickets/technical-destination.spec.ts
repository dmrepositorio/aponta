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
const permissions = { metadata: 'read' };
const installation = {
  id: 42,
  app_id: 1,
  account: { login: owner, type: 'Organization' },
  suspended_at: null,
  repository_selection: 'all',
};
function setup(settings: Record<string, string> = {}) {
  const config = new ConfigService({
    GITHUB_APP_ID: '1',
    GITHUB_APP_INSTALLATION_ID: '42',
    GITHUB_APP_PRIVATE_KEY: privateKey,
    GITHUB_DESTINATION_OWNER: owner,
    ...settings,
  });
  const flags = { isEnabled: jest.fn(() => true) };
  const github = new GithubDestinations(config, flags as never);
  const delivery = {
    repositoryName: name,
    type: {
      prefix: 'snk-java',
      aliases: ['legacy'],
      active: true,
      templateRepository: 'modelo-java',
    },
    specialty: null,
    githubOwner: null,
    githubRepository: null,
  };
  const db = {
    ticketGithubLink: { findFirst: jest.fn().mockResolvedValue(null) },
    ticketGithubIssueAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
    repositoryReservation: { findFirst: jest.fn().mockResolvedValue(null) },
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
  const option = jest.fn().mockResolvedValue(undefined);
  const service = new TechnicalDeliveriesService(
    db as never,
    access as never,
    github,
    { option } as never,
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
  return {
    option,
    db,
    access,
    delivery,
    service,
    flags,
    run,
    request,
    reply,
    connect,
  };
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
  expect((await read()).deliveries).toEqual([
    { id: 'd', typeName: 'Java', repositoryName: name, destination: null },
  ]);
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
it('pagina a instalação só com leitura de metadados e salva o repositório único após a rede', async () => {
  const { run, connect, reply, request, db, access } = setup();
  const others = [
    repository('snk-java-other'),
    { ...repository('legacy-abc'), archived: true },
  ];
  connect(others, 3);
  reply({ total_count: 3, repositories: [repository()] });
  await expect(run()).resolves.toEqual({
    owner,
    repositories: [name],
    repository: name,
    stale: false,
  });
  expect(request.mock.calls.map(([url]) => url)).toEqual(
    [
      '/app/installations/42',
      '/app/installations/42/access_tokens',
      '/installation/repositories?per_page=100&page=1',
      '/installation/repositories?per_page=100&page=2',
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
  expect(access.write.mock.invocationCallOrder[0]).toBeGreaterThan(
    request.mock.invocationCallOrder[3],
  );
  expect(db.$executeRaw.mock.calls[0]).toEqual(
    expect.arrayContaining(['d', 't', owner, name]),
  );
});
it('distingue lista vazia e ambiguidade, valida escolha explícita e recusa outro cliente', async () => {
  const { run, db, connect } = setup();
  connect([]);
  await expect(run()).resolves.toEqual({
    owner,
    repositories: [],
    repository: null,
    stale: false,
  });
  const candidates = [repository(), repository('legacy-abc')];
  connect(candidates);
  await expect(run()).resolves.toEqual({
    owner,
    repositories: [name, 'legacy-abc'],
    repository: null,
    stale: false,
  });
  connect(candidates);
  await expect(run({ repository: 'snk-java-other' })).rejects.toMatchObject({
    status: 400,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
  connect(candidates);
  await expect(run({ repository: 'legacy-abc' })).resolves.toEqual({
    owner,
    repositories: [name, 'legacy-abc'],
    repository: 'legacy-abc',
    stale: false,
  });
  expect(db.$executeRaw).toHaveBeenCalledTimes(1);
});
it('preserva escolha válida entre vários repositórios e permite alterá-la', async () => {
  const { run, connect, delivery } = setup();
  Object.assign(delivery, {
    githubOwner: owner,
    githubRepository: 'legacy-abc',
  });
  const candidates = [repository(), repository('legacy-abc')];
  connect(candidates);
  await expect(run()).resolves.toMatchObject({
    repository: 'legacy-abc',
    stale: false,
  });
  connect(candidates);
  await expect(run({ repository: name })).resolves.toMatchObject({
    repository: name,
    stale: false,
  });
});
it('não persiste após mudança de configuração do tipo durante a consulta', async () => {
  const { run, db, connect, delivery } = setup();
  connect();
  db.ticketTechnicalDelivery.findFirst
    .mockResolvedValueOnce(delivery)
    .mockResolvedValueOnce({
      ...delivery,
      type: { ...delivery.type, active: false },
    });
  await expect(run()).rejects.toMatchObject({ status: 409 });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('recusa instalação alheia, token de escrita, consulta negada e timeout', async () => {
  const { run, reply, request, db } = setup();
  reply({ ...installation, account: { login: 'other', type: 'Organization' } });
  await expect(run()).rejects.toMatchObject({ status: 502 });
  expect(request).toHaveBeenCalledTimes(1);
  reply(installation);
  reply(
    { token: 'opaque', permissions: { ...permissions, issues: 'write' } },
    201,
  );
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
    { repository: name, projectNumber: 7 },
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
  });
  connect();
  await expect(run()).resolves.toMatchObject({
    stale: true,
    repositories: [name],
    repository: null,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('falha de forma segura com lista parcial, página repetida ou dono divergente', async () => {
  const { run, connect, reply, db } = setup();
  connect([repository()], 2);
  reply({ total_count: 2, repositories: [] });
  await expect(run()).rejects.toMatchObject({ status: 502 });
  connect([repository()], 2);
  reply({ total_count: 2, repositories: [repository()] });
  await expect(run()).rejects.toMatchObject({ status: 502 });
  connect([{ ...repository(), owner: { login: 'other' } }]);
  await expect(run()).rejects.toMatchObject({ status: 502 });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});

it('não vincula por nome enquanto há confirmação pendente e restringe a retomada ao autor', async () => {
  const { db, connect, run, option } = setup();
  option.mockResolvedValue('available');
  const attempt = {
    state: 'pending',
    userId: user.id,
    ticketId: 't',
    deliveryId: 'd',
    organizationId: 'client',
    confirmationId: 'reserved',
  };
  db.repositoryReservation.findFirst.mockResolvedValue(attempt);
  connect();
  await expect(run()).resolves.toMatchObject({
    repository: null,
    repositories: [],
    creation: 'pending',
    confirmationId: 'reserved',
  });
  db.repositoryReservation.findFirst.mockResolvedValue({
    ...attempt,
    userId: 'outro',
  });
  connect();
  const result = await run();
  expect(result).toMatchObject({ creation: 'pending', repository: null });
  expect(result).not.toHaveProperty('confirmationId');
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it('oferece prévia apenas quando autorizado e sem destino', async () => {
  const { connect, run, option } = setup();
  option.mockResolvedValue('available');
  const model = { ...repository('modelo-java'), id: 51, is_template: true };
  connect([model]);
  await expect(run()).resolves.toMatchObject({ creation: 'available' });
});
it.each(['selected', undefined])(
  'não oferece criação se a cobertura for %s, mas preserva busca',
  async (repository_selection) => {
    const { reply, run, option } = setup();
    option.mockResolvedValue('available');
    for (const repositories of [[], [repository()]]) {
      reply({ ...installation, repository_selection });
      reply({ token: 'opaque', permissions }, 201);
      reply({ total_count: repositories.length, repositories });
      await expect(run()).resolves.toMatchObject(
        repositories.length
          ? { repository: name }
          : { creation: 'incomplete', repository: null },
      );
    }
  },
);
it('orienta a configurar o modelo sem oferecer criação se a consulta completa não o encontrou', async () => {
  const { connect, run, option } = setup();
  option.mockResolvedValue('available');
  connect([]);
  await expect(run()).resolves.toMatchObject({ creation: 'model-required' });
});
it('impede trocar o destino de uma entrega com issue', async () => {
  const { db, delivery, connect, run } = setup();
  Object.assign(delivery, { githubOwner: owner, githubRepository: name });
  db.ticketGithubLink.findFirst.mockResolvedValue({ id: 'linked' });
  const other = 'snk-java-fiscal-abc';
  connect([repository(), repository(other)]);
  await expect(run({ repository: other })).rejects.toMatchObject({
    status: 409,
  });
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
