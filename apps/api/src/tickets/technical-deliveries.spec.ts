import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { TechnicalDeliveriesService } from './technical-deliveries.service';
const user = { id: 'tech', role: 'AGENT' } as const;
const client = { id: 'org', name: 'Cliente', acronym: 'abc' };
const java = {
  id: 'java',
  name: 'Java',
  prefix: 'snk-java',
  aliases: [],
  active: true,
};
const created = {
  id: 'd',
  typeName: 'Java',
  repositoryName: 'snk-java-fiscal-abc',
};
function setup() {
  const db = {
    ticketGithubLink: { findFirst: jest.fn().mockResolvedValue(null) },
    ticketGithubIssueAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
    ticket: {
      findUnique: jest.fn().mockResolvedValue({
        commercialOrganization: client,
        requester: { organization: null },
      }),
    },
    developmentType: {
      findMany: jest.fn().mockResolvedValue([java]),
      findFirst: jest.fn().mockResolvedValue(java),
    },
    repositoryReservation: { findFirst: jest.fn().mockResolvedValue(null) },
    ticketTechnicalDelivery: {
      findMany: jest.fn().mockResolvedValue([created]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    $queryRaw: jest.fn().mockResolvedValue([created]),
  };
  const access = {
    management: jest.fn().mockResolvedValue(false),
    write: jest.fn().mockImplementation((id, user, run) => run(db)),
  };
  const service = new TechnicalDeliveriesService(
    db as never,
    access as never,
    { available: () => false } as never,
    {} as never,
  );
  return { service, db, access };
}
it('expõe o catálogo e as entregas do cliente apenas no escopo autorizado', async () => {
  const { service, db, access } = setup();
  await expect(service.read('t', user)).resolves.toEqual({
    canManage: false,
    canConfigure: false,
    destinationsEnabled: false,
    organization: client,
    types: [java],
    deliveries: [{ ...created, destination: null }],
  });
  expect(access.management).toHaveBeenCalledWith('t', user);
  expect(db.ticketTechnicalDelivery.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { ticketId: 't', organizationId: client.id },
    }),
  );
});
it('não confia em cliente enviado pelo navegador e recusa especialidade com separador indevido', async () => {
  const { service } = setup();
  for (const extra of [
    { organizationId: 'x' },
    { specialty: 'a--b' },
    { specialty: 'a'.repeat(33) },
    { specialty: 'x/y' },
  ]) {
    await expect(
      service.create('t', { typeId: 'java', ...extra }, user),
    ).rejects.toThrow(BadRequestException);
  }
});
it('exige cliente e acrônimo mesmo quando o nome é conhecido', async () => {
  const { service, db } = setup();
  for (const commercialOrganization of [null, { ...client, acronym: null }]) {
    db.ticket.findUnique.mockResolvedValue({
      commercialOrganization,
      requester: { organization: null },
    });
    await expect(service.create('t', { typeId: 'java' }, user)).rejects.toThrow(
      ConflictException,
    );
  }
  expect(db.$queryRaw).not.toHaveBeenCalled();
});
it('monta o nome no servidor e não altera a entrega em duplicidade', async () => {
  const { service, db } = setup();
  await expect(
    service.create('t', { typeId: 'java', specialty: ' Fiscal ' }, user),
  ).resolves.toEqual(created);
  expect(db.developmentType.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'java', active: true } }),
  );
  expect(db.$queryRaw.mock.calls[0]).toEqual(
    expect.arrayContaining(['t', 'org', 'java', 'snk-java-fiscal-abc']),
  );
  db.$queryRaw.mockResolvedValueOnce([]);
  await expect(
    service.create('t', { typeId: 'java', specialty: 'fiscal' }, user),
  ).rejects.toThrow(ConflictException);
});
it('protege as duas escritas pelas permissões da mesa e não remove entrega alheia', async () => {
  const { service, db, access } = setup();
  await expect(service.remove('t', 'alien', user)).rejects.toThrow(
    NotFoundException,
  );
  expect(db.ticketTechnicalDelivery.deleteMany).toHaveBeenCalledWith({
    where: { id: 'alien', ticketId: 't', organizationId: 'org' },
  });
  access.write.mockRejectedValue(new ForbiddenException());
  await expect(service.create('t', { typeId: 'java' }, user)).rejects.toThrow(
    ForbiddenException,
  );
  await expect(service.remove('t', 'd', user)).rejects.toThrow(
    ForbiddenException,
  );
});

it('seleciona o modelo apenas no catálogo administrativo', async () => {
  const { service, db } = setup();
  await service.read('t', user);
  expect(db.developmentType.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      select: expect.objectContaining({ templateRepository: false }),
    }),
  );
  await service.read('t', { ...user, role: 'ADMIN' });
  expect(db.developmentType.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      select: expect.objectContaining({ templateRepository: true }),
    }),
  );
});

it.each(['pending', 'created', 'linked'])(
  'preserva a retomada durante a remoção no estado %s',
  async (state) => {
    const { db, service, access } = setup();
    db.ticketTechnicalDelivery.deleteMany.mockResolvedValue({ count: 1 });
    db.repositoryReservation.findFirst.mockImplementation(async ({ where }) =>
      where.state.in.includes(state) ? { id: 'r' } : null,
    );
    if (state === 'linked') {
      await expect(service.remove('t', 'd', user)).resolves.toEqual({
        id: 'd',
      });
      expect(db.ticketTechnicalDelivery.deleteMany).toHaveBeenCalledTimes(1);
    } else {
      await expect(service.remove('t', 'd', user)).rejects.toMatchObject({
        status: 409,
        message: expect.stringMatching(/vínculo/i),
      });
      expect(db.ticketTechnicalDelivery.deleteMany).not.toHaveBeenCalled();
    }
    expect(access.write).toHaveBeenCalledWith('t', user, expect.any(Function));
    expect(db.repositoryReservation.findFirst).toHaveBeenCalledWith({
      where: {
        ticketId: 't',
        deliveryId: 'd',
        organizationId: 'org',
        state: { in: ['pending', 'created'] },
      },
      select: { id: true },
    });
  },
);
it.each(['ticketGithubLink', 'ticketGithubIssueAttempt'] as const)(
  'impede exclusão com %s ativo',
  async (source) => {
    const { db, service } = setup();
    db[source].findFirst.mockResolvedValue({ id: 'active' });
    await expect(service.remove('t', 'd', user)).rejects.toMatchObject({
      status: 409,
    });
    expect(db.ticketTechnicalDelivery.deleteMany).not.toHaveBeenCalled();
  },
);
