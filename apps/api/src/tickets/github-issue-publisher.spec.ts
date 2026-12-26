import { generateKeyPairSync, verify } from 'node:crypto';
import {
  BadGatewayException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GithubIssuePublisher } from './github-issue-publisher';

const repository = 'dmrepositorio/aponta';
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const configuration: Record<string, string> = {
  GITHUB_APP_ID: '123',
  GITHUB_APP_INSTALLATION_ID: '456',
  GITHUB_APP_PRIVATE_KEY: privateKey
    .export({ type: 'pkcs8', format: 'pem' })
    .toString()
    .replaceAll('\n', '\\n'),
};
const grant = {
  token: 'test-token',
  permissions: { issues: 'write' },
  repositories: [{ full_name: repository }],
};
function setup(values = configuration) {
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('rede bloqueada'));
  const publisher = new GithubIssuePublisher({
    get: (key: string) => values[key],
  } as never);
  return { publisher, fetchMock };
}
afterEach(() => jest.restoreAllMocks());
it('assina JWT de curta duração, restringe o token e envia somente o texto confirmado', async () => {
  const { publisher, fetchMock } = setup();
  expect(publisher.available()).toBe(true);
  fetchMock
    .mockResolvedValueOnce(Response.json(grant, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ number: 42 }, { status: 201 }));
  const publish = await publisher.prepare(repository);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await expect(publish('Título', 'Texto\nexato')).resolves.toBe(42);
  const [[tokenPath, tokenOptions], [path, options]] = fetchMock.mock.calls;
  expect(tokenPath).toBe(
    'https://api.github.com/app/installations/456/access_tokens',
  );
  expect(JSON.parse(String(tokenOptions?.body))).toEqual({
    repositories: ['aponta'],
    permissions: { issues: 'write' },
  });
  const [header, payload, signature] = new Headers(tokenOptions?.headers)
    .get('authorization')!
    .slice(7)
    .split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
  expect(String(claims.iss)).toBe('123');
  expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
  expect(
    verify(
      'RSA-SHA256',
      Buffer.from(header + '.' + payload),
      publicKey,
      Buffer.from(signature, 'base64url'),
    ),
  ).toBe(true);
  expect(path).toBe('https://api.github.com/repos/dmrepositorio/aponta/issues');
  expect(JSON.parse(String(options?.body))).toEqual({
    title: 'Título',
    body: 'Texto\nexato',
  });
  expect(new Headers(options?.headers).get('authorization')).toBe(
    'Bearer test-token',
  );
  for (const init of [tokenOptions, options])
    expect(init).toMatchObject({
      method: 'POST',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
});
it('não usa configuração incompleta ou chave de login', async () => {
  const { publisher, fetchMock } = setup({ GITHUB_CLIENT_SECRET: 'oauth' });
  expect(publisher.available()).toBe(false);
  await expect(publisher.prepare(repository)).rejects.toThrow(
    ServiceUnavailableException,
  );
  expect(fetchMock).not.toHaveBeenCalled();
});
it.each([
  {},
  { ...grant, repositories: [{ full_name: 'outra/aponta' }] },
  { ...grant, permissions: { issues: 'read' } },
  { ...grant, repositories: [] },
])('recusa token sem isolamento de destino %#', async (response) => {
  const { publisher, fetchMock } = setup();
  fetchMock.mockResolvedValueOnce(Response.json(response, { status: 201 }));
  await expect(publisher.prepare(repository)).rejects.toThrow(
    ServiceUnavailableException,
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it.each([500, 201, 200, 302, 408, 0, 422])(
  'não repete POST e distingue resposta %i sem sucesso confirmado',
  async (status) => {
    const { publisher, fetchMock } = setup();
    fetchMock.mockResolvedValueOnce(Response.json(grant, { status: 201 }));
    if (status)
      fetchMock.mockResolvedValueOnce(
        new Response(status === 201 ? 'inválido' : '{"number":42}', { status }),
      );
    const publish = await publisher.prepare(repository);
    await expect(publish('a', 'b')).rejects.toThrow(
      status === 422 ? BadGatewayException : GatewayTimeoutException,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  },
);

const issue = {
  number: 42,
  repository_url: 'https://api.github.com/repos/' + repository,
};
function readFixture(payload: object) {
  const { publisher, fetchMock } = setup();
  fetchMock
    .mockResolvedValueOnce(
      Response.json(
        { ...grant, permissions: { issues: 'read' } },
        { status: 201 },
      ),
    )
    .mockResolvedValueOnce(Response.json(payload));
  return { publisher, fetchMock };
}
it('pede apenas leitura da issue do repositório confirmado', async () => {
  const { publisher, fetchMock } = readFixture(issue);
  await publisher.verifyIssue(repository, 42);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    repositories: ['aponta'],
    permissions: { issues: 'read' },
  });
  expect(fetchMock).toHaveBeenLastCalledWith(
    issue.repository_url + '/issues/42',
    expect.objectContaining({ method: 'GET', redirect: 'error' }),
  );
});
it.each([
  { ...issue, number: 41 },
  { ...issue, pull_request: {} },
  { ...issue, repository_url: issue.repository_url + '2' },
  {},
])('recusa PR ou referência divergente %#', async (payload) => {
  const { publisher } = readFixture(payload);
  await expect(publisher.verifyIssue(repository, 42)).rejects.toThrow();
});
