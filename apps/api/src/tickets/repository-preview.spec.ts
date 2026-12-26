import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
  HEADERS_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { PERMISSIONS_KEY } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RepositoryCreationController } from './repository-creation.controller';
import { RepositoryPreviewService } from './repository-preview.service';
const user = { id: 'actor', role: 'AGENT' } as const;
const template = 'modelo-java';
const type = {
  active: true,
  prefix: 'snk-java',
  aliases: [],
  templateRepository: template,
};
const name = 'snk-java-fiscal-abc';
const delivery = {
  typeId: 'java',
  type,
  specialty: 'fiscal',
  repositoryName: name,
  githubOwner: null,
  githubRepository: null,
};
const ticket = {
  serviceDeskId: 'desk',
  commercialOrganization: { id: 'org', acronym: 'abc' },
};
const remote = {
  owner: 'dmrepositorio',
  templateId: '137',
  installationId: '200',
};
function setup() {
  const db = {
    ticket: { findUnique: jest.fn().mockResolvedValue(ticket) },
    ticketTechnicalDelivery: {
      findFirst: jest.fn().mockResolvedValue(delivery),
    },
    repositoryReservation: { findFirst: jest.fn().mockResolvedValue(null) },
    repositoryPreview: {
      create: jest.fn().mockResolvedValue({ id: 'opaque' }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const assertAllowed = jest.fn().mockResolvedValue(undefined);
  const inspectCreation = jest.fn().mockResolvedValue(remote);
  const service = new RepositoryPreviewService(
    db as never,
    { assertAllowed } as never,
    { inspectCreation } as never,
    {
      write: jest.fn((_id, _user, fn) =>
        fn({
          ...db,
          ticketTechnicalDelivery: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        }),
      ),
    } as never,
  );
  const controller = new RepositoryCreationController(service);
  const run = (body: unknown = {}) =>
    controller.preview('ticket', 'delivery', body, user);
  return { db, run, assertAllowed, inspectCreation };
}
it('protege a rota de prévia e evita cache', () => {
  const controller = RepositoryCreationController;
  expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toEqual([
    JwtAuthGuard,
    PermissionsGuard,
  ]);
  expect(Reflect.getMetadata(PERMISSIONS_KEY, controller)).toEqual([
    'MANAGE_JIRA_GITHUB_ISSUES',
  ]);
  expect(Reflect.getMetadata(PATH_METADATA, controller)).toBe(
    'tickets/:id/technical-deliveries/:deliveryId/repository',
  );
  const preview = controller.prototype.preview;
  expect(Reflect.getMetadata(PATH_METADATA, preview)).toBe('preview');
  expect(Reflect.getMetadata(HTTP_CODE_METADATA, preview)).toBe(200);
  expect(Reflect.getMetadata(HEADERS_METADATA, preview)).toContainEqual({
    name: 'Cache-Control',
    value: 'private, no-store',
  });
});
it('grava apenas a prévia por dez minutos, com todos os vínculos e sem expor identificadores internos', async () => {
  const { run, db, assertAllowed, inspectCreation } = setup();
  const start = Date.now();
  await expect(run()).resolves.toEqual({
    owner: remote.owner,
    name,
    template,
    private: true,
    confirmationId: 'opaque',
    prefix: 'snk-java',
    specialty: 'fiscal',
    acronym: 'abc',
  });
  expect(assertAllowed).toHaveBeenCalledTimes(3);
  expect(assertAllowed).toHaveBeenCalledWith('ticket', user);
  expect(inspectCreation).toHaveBeenCalledWith(
    expect.objectContaining({
      type,
      repositoryName: name,
      specialty: 'fiscal',
      typeId: 'java',
      serviceDeskId: 'desk',
      organizationId: 'org',
      acronym: 'abc',
      saved: null,
    }),
  );
  expect(db.repositoryPreview.create).toHaveBeenCalledTimes(1);
  const payload = db.repositoryPreview.create.mock.calls[0][0].data;
  expect(payload).toEqual({
    ...remote,
    originalName: name,
    specialty: 'fiscal',
    userId: user.id,
    ticketId: 'ticket',
    deliveryId: 'delivery',
    organizationId: 'org',
    serviceDeskId: 'desk',
    typeId: 'java',
    name,
    template,
    expiresAt: expect.any(Date),
  });
  expect(payload.expiresAt.getTime()).toBeGreaterThanOrEqual(start + 600000);
  expect(payload.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 600000);
  expect(db.repositoryPreview.deleteMany).toHaveBeenCalledWith({
    where: {
      OR: [
        { userId: user.id, ticketId: 'ticket', deliveryId: 'delivery' },
        { expiresAt: { lte: expect.any(Date) } },
      ],
    },
  });
});
it('recusa manipulação da prévia e acesso insuficiente antes de consultar o modelo', async () => {
  const { run, db, assertAllowed, inspectCreation } = setup();
  for (const body of [
    { owner: 'dmrepositorio' },
    { name },
    { template },
    { private: true },
    null,
    [],
  ])
    await expect(run(body)).rejects.toMatchObject({ status: 400 });
  assertAllowed.mockRejectedValue(new ForbiddenException());
  await expect(run()).rejects.toMatchObject({ status: 403 });
  expect(db.ticket.findUnique).not.toHaveBeenCalled();
  expect(inspectCreation).not.toHaveBeenCalled();
  expect(db.repositoryPreview.create).not.toHaveBeenCalled();
});
it('impede prévia para entrega alheia, tipo inativo, nome divergente ou destino anterior', async () => {
  const { run, db, inspectCreation } = setup();
  db.ticketTechnicalDelivery.findFirst.mockResolvedValueOnce(null);
  await expect(run()).rejects.toMatchObject({ status: 404 });
  for (const change of [
    { type: { ...type, active: false } },
    { repositoryName: 'snk-java-fiscal-other' },
    { githubOwner: 'dmrepositorio', githubRepository: name },
  ]) {
    db.ticketTechnicalDelivery.findFirst.mockResolvedValueOnce({
      ...delivery,
      ...change,
    });
    await expect(run()).rejects.toMatchObject({ status: 409 });
  }
  expect(inspectCreation).not.toHaveBeenCalled();
  expect(db.repositoryPreview.create).not.toHaveBeenCalled();
});
it('orienta configuração pelo administrador sem modelo', async () => {
  const { run, db, inspectCreation } = setup();
  db.ticketTechnicalDelivery.findFirst.mockResolvedValue({
    ...delivery,
    type: { ...type, templateRepository: null },
  });
  await expect(run()).rejects.toThrow(/administrador/i);
  expect(inspectCreation).not.toHaveBeenCalled();
});
it('não emite confirmação quando a inspeção encontra candidato ou falha', async () => {
  const { run, db, inspectCreation } = setup();
  inspectCreation
    .mockRejectedValueOnce(new ConflictException())
    .mockRejectedValueOnce(new ServiceUnavailableException());
  await expect(run()).rejects.toMatchObject({ status: 409 });
  await expect(run()).rejects.toMatchObject({ status: 503 });
  expect(db.repositoryPreview.create).not.toHaveBeenCalled();
});
it('revalida permissão, mesa e modelo após inspeção', async () => {
  const { run, db, assertAllowed } = setup();
  assertAllowed
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new ForbiddenException());
  await expect(run()).rejects.toMatchObject({ status: 403 });
  db.ticket.findUnique
    .mockResolvedValueOnce(ticket)
    .mockResolvedValueOnce({ ...ticket, serviceDeskId: 'other' });
  await expect(run()).rejects.toMatchObject({ status: 409 });
  db.ticketTechnicalDelivery.findFirst
    .mockResolvedValueOnce(delivery)
    .mockResolvedValueOnce({
      ...delivery,
      type: { ...type, templateRepository: 'changed' },
    });
  await expect(run()).rejects.toMatchObject({ status: 409 });
  expect(db.repositoryPreview.create).not.toHaveBeenCalled();
});

it.each([
  [' Financeiro ', 'financeiro', 'snk-java-financeiro-abc'],
  ['', null, 'snk-java-abc'],
] as const)(
  'recalcula no servidor a especialidade %s sem alterar a entrega',
  async (input, specialty, expected) => {
    const { run, db, inspectCreation } = setup();
    await expect(run({ specialty: input })).resolves.toMatchObject({
      prefix: 'snk-java',
      acronym: 'abc',
      specialty,
      name: expected,
    });
    expect(inspectCreation).toHaveBeenCalledWith(
      expect.objectContaining({ repositoryName: expected, specialty }),
    );
    expect(db.repositoryPreview.create.mock.calls[0][0].data).toMatchObject({
      name: expected,
      originalName: name,
      specialty,
    });
  },
);
it('recusa especialidade inválida e partes fixas adulteradas sem consultar o GitHub', async () => {
  const { run, inspectCreation } = setup();
  for (const body of [
    { prefix: 'snk-bd' },
    { acronym: 'xyz' },
    { specialty: 'a'.repeat(33) },
    { specialty: 'a--b' },
    { specialty: '../abc' },
    { specialty: null },
  ]) {
    await expect(run(body)).rejects.toMatchObject({ status: 400 });
  }
  expect(inspectCreation).not.toHaveBeenCalled();
});
