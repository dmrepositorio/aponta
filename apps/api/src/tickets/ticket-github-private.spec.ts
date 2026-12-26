import { generateKeyPairSync } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { GithubDestinations } from './github-destinations';
import { TicketGithubLinksService } from './ticket-github-links.service';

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
    ticketGithubLink: { findMany: jest.fn().mockResolvedValue([]) },
    ticketGithubIssueAttempt: { findMany: jest.fn().mockResolvedValue([]) },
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
  const publisher = { available: () => true };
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
  return { service, db, flags, delivery, ticket, permissions, request, list };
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
