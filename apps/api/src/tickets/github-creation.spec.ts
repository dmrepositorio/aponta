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
