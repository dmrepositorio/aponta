import { generateKeyPairSync } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { GithubDestinations } from './github-destinations';

const pem = generateKeyPairSync('rsa', {
  modulusLength: 2048,
}).privateKey.export({ type: 'pkcs8', format: 'pem' });
const owner = 'dmrepositorio';
const template = 'modelo-java';
const repo = {
  owner: { login: owner },
  archived: false,
  name: template,
  id: 51,
  is_template: true,
};
const installation = {
  id: 42,
  app_id: 1,
  account: { login: owner, type: 'Organization' },
  suspended_at: null,
  repository_selection: 'all',
};
export function creationFixture() {
  const github = new GithubDestinations(
    new ConfigService({
      GITHUB_APP_ID: '1',
      GITHUB_APP_INSTALLATION_ID: '42',
      GITHUB_APP_PRIVATE_KEY: String(pem),
      GITHUB_DESTINATION_OWNER: owner,
    }),
    { isEnabled: () => true } as never,
  );
  const target = {
    acronym: 'abc',
    specialty: null,
    type: { prefix: 'snk-java', aliases: [], templateRepository: template },
    saved: null,
    repositoryName: 'snk-java-abc',
  };
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('rede inesperada'));
  const reply = (payload: unknown, status = 200) =>
    request.mockResolvedValueOnce(Response.json(payload, { status }));
  const connect = (repos: unknown[] = [repo], total_count = repos.length) => {
    reply(installation);
    reply({ token: 'test', permissions: { metadata: 'read' } }, 201);
    reply({ total_count, repositories: repos });
  };
  const inspect = () => github.inspectCreation(target);
  return { inspect, request, reply, connect, target, github };
}
afterEach(() => jest.restoreAllMocks());
it('oferece criação somente após consultar todos os destinos e validar o modelo sem escrever', async () => {
  const { connect, inspect, request } = creationFixture();
  connect();
  await expect(inspect()).resolves.toEqual({
    owner,
    installationId: '42',
    templateId: '51',
  });
  expect(request.mock.calls.map(([url]) => String(url))).toEqual([
    'https://api.github.com/app/installations/42',
    'https://api.github.com/app/installations/42/access_tokens',
    'https://api.github.com/installation/repositories?per_page=100&page=1',
  ]);
});
it.each(
  [
    [],
    [{ ...repo, archived: true }],
    [{ ...repo, is_template: false }],
    [{ ...repo, owner: { login: 'outra' } }],
    [repo, { ...repo, name: 'snk-java-abc' }],
    [
      repo,
      { ...repo, name: 'snk-java-x-abc' },
      { ...repo, name: 'snk-java-y-abc' },
    ],
    [repo, { ...repo, name: 'snk-java-abc', archived: true }],
  ].map((repos) => ({ repos })),
)(
  'recusa modelo inválido, nome ocupado ou alternativas existentes %#',
  async ({ repos }) => {
    const { connect, inspect } = creationFixture();
    connect(repos);
    await expect(inspect()).rejects.toHaveProperty('status');
  },
);
it('recusa instalação parcial', async () => {
  const { reply, inspect } = creationFixture();
  reply({ ...installation, repository_selection: 'selected' });
  await expect(inspect()).rejects.toMatchObject({ status: 503 });
});
it('não considera uma página incompleta como ausência', async () => {
  const { connect, reply, inspect } = creationFixture();
  connect([repo], 2);
  reply({ total_count: 2, repositories: [] });
  await expect(inspect()).rejects.toMatchObject({ status: 503 });
});

const preview = {
  owner,
  installationId: '42',
  name: 'snk-java-abc',
  template,
  templateId: '51',
};
const created = {
  created_at: '2026-01-01T00:00:00Z',
  owner: { login: owner },
  id: 123,
  private: true,
  name: preview.name,
  archived: false,
  template_repository: repo,
};
const grant = {
  token: 'test',
  permissions: {
    contents: 'read',
    metadata: 'read',
    repository_creation: 'write',
  },
};
it('prepara uma única geração privada com autorização específica', async () => {
  const { github, reply, request } = creationFixture();
  reply(installation);
  reply(grant, 201);
  reply(created, 201);
  const send = await github.prepareCreation(preview as never);
  expect(request).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    permissions: { contents: 'read', repository_creation: 'write' },
  });
  await expect(send()).resolves.toBe('123');
  expect(request.mock.calls[2][0]).toBe(
    'https://api.github.com/repos/dmrepositorio/modelo-java/generate',
  );
  expect(JSON.parse(String(request.mock.calls[2][1]?.body))).toEqual({
    owner,
    name: preview.name,
    private: true,
    include_all_branches: false,
  });
  await expect(send()).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(3);
});
it.each([
  { private: false },
  { owner: { login: 'outro' } },
  { archived: true },
  { name: 'outro' },
])('recusa resultado divergente %#', async (diff) => {
  const { github, reply } = creationFixture();
  reply(installation);
  reply(grant, 201);
  reply({ ...created, ...diff }, 201);
  const send = await github.prepareCreation(preview as never);
  await expect(send()).rejects.toThrow();
});
it('recusa permissão de administração ampla', async () => {
  const { github, reply } = creationFixture();
  reply(installation);
  reply(
    {
      ...grant,
      permissions: { ...grant.permissions, administration: 'write' },
    },
    201,
  );
  await expect(github.prepareCreation(preview as never)).rejects.toMatchObject({
    status: 503,
  });
});
it.each([
  [created, null, '123'],
  [{ ...created, template_repository: null }, null, null],
  [created, '321', null],
  [{ ...created, private: false }, '123', null],
] as const)(
  'reconcilia só identidade comprovada sem gerar novamente %#',
  async (result, remoteId, expected) => {
    const { github, reply, request } = creationFixture();
    reply(installation);
    reply({ token: 'test', permissions: { metadata: 'read' } }, 201);
    reply(result);
    await expect(
      github.reconcileCreation({
        ...preview,
        remoteId,
        createdAt: new Date(0),
      } as never),
    ).resolves.toBe(expected);
    expect(request.mock.calls[2][0]).toBe(
      'https://api.github.com/repos/dmrepositorio/snk-java-abc',
    );
    expect(request.mock.calls[2][1]?.method).toBe('GET');
  },
);

it('inicia o prazo de geração após a reinspeção, mesmo se o prazo de autenticação expirou', async () => {
  const { github, reply, request } = creationFixture();
  const auth = new AbortController();
  jest.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(auth.signal);
  reply(installation);
  reply(grant, 201);
  const send = await github.prepareCreation(preview as never);
  auth.abort();
  request.mockImplementationOnce(async (_, options) => {
    options?.signal?.throwIfAborted();
    return Response.json(created, { status: 201 });
  });
  await expect(send()).resolves.toBe('123');
  expect(request.mock.calls[2][1]?.signal).not.toBe(auth.signal);
});
