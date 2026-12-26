import { TicketGithubLinksService } from './ticket-github-links.service';
const user = { id: 'agent', role: 'AGENT' } as const;
const requestId = 'a2588f6c-330a-4d81-ae08-18b8a866caa3';
const repository = 'dmrepositorio/snk-java-abc';
const url = 'https://github.com/' + repository + '/issues/47';
const body = { requestId, confirmed: true, url };
const visible = {
  requestId,
  deliveryId: 'd',
  repository,
  createdAt: new Date(),
};
function fixture() {
  const context = {
    commercialOrganization: { id: 'org', acronym: 'abc' },
    serviceDeskId: 'desk',
    technicalDeliveries: [
      {
        id: 'd',
        typeName: 'Java',
        organizationId: 'org',
        repositoryName: 'snk-java-abc',
        type: { active: true, prefix: 'snk-java', aliases: [] },
        githubOwner: 'dmrepositorio',
        githubRepository: 'snk-java-abc',
      },
    ],
  };
  const db = {
    ticket: {
      findUnique: jest.fn().mockResolvedValue(context),
      findFirst: jest
        .fn()
        .mockResolvedValue({ serviceDesk: { listedGroupsOnly: false } }),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({ ...user, active: true }),
    },
    ticketGithubLink: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
    },
    ticketGithubIssueAttempt: {
      findMany: jest
        .fn()
        .mockImplementation(async ({ where }) =>
          where.number === null ? [visible] : [],
        ),
    },
    $transaction: jest.fn().mockImplementation((run) => run(db)),
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const publisher = {
    verifyIssue: jest.fn(),
    prepare: jest.fn(),
    available: () => true,
  };
  const permissions = { hasPermission: jest.fn().mockResolvedValue(true) };
  const github = {
    available: () => true,
    resolve: jest.fn().mockResolvedValue({
      owner: 'dmrepositorio',
      repository: 'snk-java-abc',
    }),
  };
  const service = new TicketGithubLinksService(
    db as never,
    { isEnabled: (flag: string) => flag !== 'github-criar-issue' } as never,
    { ticketWhere: async () => ({}) } as never,
    {} as never,
    {
      get: (name: string) =>
        name === 'GITHUB_LINK_REPOSITORIES' ? repository : undefined,
    } as never,
    publisher as never,
    github as never,
    permissions as never,
  );
  return { service, context, db, publisher, github, permissions };
}
it('mostra somente reservas do ator e do destino autorizados com timeout ou abandono há dois minutos', async () => {
  const { service, db } = fixture();
  const start = Date.now();
  await expect(service.read('t', user)).resolves.toMatchObject({
    canCreate: false,
    uncertainIssues: [visible],
  });
  const [query] = db.ticketGithubIssueAttempt.findMany.mock.calls.find(
    ([q]) => q.where.number === null,
  )!;
  expect(query.where).toMatchObject({
    ticketId: 't',
    actorId: user.id,
    rejected: false,
    linkedAt: null,
    number: null,
    OR: [
      {
        deliveryId: 'd',
        repository,
        organizationId: 'org',
        serviceDeskId: 'desk',
      },
    ],
  });
  expect(query.select).toEqual({
    requestId: true,
    repository: true,
    deliveryId: true,
    createdAt: true,
  });
  expect(query.where.AND.OR[0]).toEqual({ uncertainAt: { not: null } });
  const threshold = query.where.AND.OR[1].createdAt.lte.getTime();
  expect(threshold).toBeGreaterThanOrEqual(start - 120000);
  expect(threshold).toBeLessThanOrEqual(Date.now() - 120000);
});
it.each([true, false])(
  'confere e resolve reserva exata sem publicar novamente, vínculo anterior %s',
  async (existing) => {
    const { service, db, publisher } = fixture();
    if (existing)
      db.ticketGithubLink.findFirst.mockResolvedValue({
        deliveryId: 'd',
        kind: 'ISSUE',
      });
    await expect(service.reconcile('t', body, user)).resolves.toEqual({
      number: 47,
      linked: true,
    });
    expect(publisher.verifyIssue).toHaveBeenCalledWith(repository, 47);
    expect(publisher.prepare).not.toHaveBeenCalled();
    expect(db.ticketGithubLink.create).toHaveBeenCalledTimes(existing ? 0 : 1);
    expect(db.$executeRaw.mock.calls[0]).toEqual(
      expect.arrayContaining([
        requestId,
        'agent',
        't',
        repository,
        'd',
        'desk',
        'org',
        47,
      ]),
    );
  },
);
it('encerra apenas a tentativa que o ator confirmou não criada, sem escrita externa', async () => {
  const { service, db, publisher } = fixture();
  await expect(
    service.reconcile('t', { ...body, url: null }, user),
  ).resolves.toEqual({ number: null, linked: false });
  expect(db.$executeRaw.mock.calls[0]).toContain(requestId);
  expect(db.$executeRaw.mock.calls[0][0].join('')).toContain('"rejected"');
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  expect(publisher.verifyIssue).not.toHaveBeenCalled();
  expect(publisher.prepare).not.toHaveBeenCalled();
});
it.each([
  { confirmed: false },
  { deliveryId: 'outro' },
  { url: url.replace('/issues/', '/pull/') },
  { url: url.replace('abc', 'xyz') },
  { url: '' },
  { requestId: 'bad' },
])('recusa confirmação inválida %#', async (changes) => {
  const { service, db, publisher } = fixture();
  await expect(
    service.reconcile('t', { ...body, ...changes }, user),
  ).rejects.toThrow();
  expect(db.$executeRaw).not.toHaveBeenCalled();
  expect(publisher.verifyIssue).not.toHaveBeenCalled();
});
it('recusa tentativa em curso, de outro ator ou fora do escopo antes de consultar GitHub', async () => {
  const { service, db, publisher } = fixture();
  db.ticketGithubIssueAttempt.findMany.mockResolvedValue([]);
  await expect(service.reconcile('t', body, user)).rejects.toThrow();
  expect(publisher.verifyIssue).not.toHaveBeenCalled();
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
it.each([
  'permissão',
  'destino',
  'mesa',
  'cliente',
  'concorrência',
  'duplicidade',
])(
  'não associa se houver perda de %s ou disputa durante a conferência',
  async (reason) => {
    const { service, db, publisher, context, permissions } = fixture();
    publisher.verifyIssue.mockImplementation(() => {
      if (reason === 'permissão')
        permissions.hasPermission.mockResolvedValue(false);
      if (reason === 'destino')
        context.technicalDeliveries[0].githubRepository = 'snk-bd-abc';
      if (reason === 'mesa') context.serviceDeskId = 'outra';
      if (reason === 'cliente') context.commercialOrganization.id = 'outro';
      if (reason === 'concorrência') db.$executeRaw.mockResolvedValue(0);
      if (reason === 'duplicidade')
        db.$executeRaw.mockRejectedValue({
          code: 'P2010',
          meta: { code: '23505' },
        });
    });
    await expect(service.reconcile('t', body, user)).rejects.toMatchObject({
      status: expect.any(Number),
    });
    expect(publisher.verifyIssue).toHaveBeenCalledTimes(1);
    expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  },
);

it.each([
  { code: 'P2002' },
  {
    code: 'P2010',
    meta: { driverAdapterError: { cause: { originalCode: '23505' } } },
  },
])(
  'não expõe o repositório de outra conta em conflito de unicidade %#',
  async (error) => {
    const { service, db } = fixture();
    db.$executeRaw.mockRejectedValue(error);
    await expect(service.reconcile('t', body, user)).rejects.toMatchObject({
      status: 409,
    });
    expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
  },
);

it('recusa um vínculo preexistente de outra entrega', async () => {
  const { service, db } = fixture();
  db.ticketGithubLink.findFirst.mockResolvedValue({
    deliveryId: 'outra',
    kind: 'ISSUE',
  });
  await expect(service.reconcile('t', body, user)).rejects.toMatchObject({
    status: 409,
  });
  expect(db.ticketGithubLink.create).not.toHaveBeenCalled();
});
