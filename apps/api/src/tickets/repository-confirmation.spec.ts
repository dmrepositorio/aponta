import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  GUARDS_METADATA,
  PATH_METADATA,
  HEADERS_METADATA,
} from '@nestjs/common/constants';
import { PERMISSIONS_KEY } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RepositoryConfirmationController } from './repository-confirmation.controller';
import { RepositoryConfirmationService } from './repository-confirmation.service';
const confirmationId = 'e3f48fa9-5702-4aec-a092-64bc4ae69bc3';
const name = 'snk-java-abc';
const owner = 'dmrepositorio';
const template = 'modelo-java';
const snapshot = {
  userId: 'agent',
  ticketId: 'ticket',
  deliveryId: 'delivery',
  organizationId: 'org',
  serviceDeskId: 'desk',
  typeId: 'type',
  owner,
  name,
  template,
  templateId: '75',
  installationId: '42',
};
const preview = {
  ...snapshot,
  originalName: name,
  specialty: null,
  id: confirmationId,
  expiresAt: new Date(Date.now() + 600000),
};
const reservation = {
  ...snapshot,
  confirmationId,
  id: 'reservation',
  state: 'pending',
  remoteId: null,
};
const user = { id: 'agent', role: 'AGENT' } as const;
const ticket = {
  serviceDeskId: 'desk',
  commercialOrganization: { id: 'org', acronym: 'abc' },
};
const delivery = {
  repositoryName: name,
  typeId: 'type',
  type: {
    active: true,
    prefix: 'snk-java',
    templateRepository: template,
    aliases: [],
  },
  specialty: null,
  githubOwner: null,
  githubRepository: null,
};
const destination = { owner, repository: name };
function setup() {
  const tx = {
    repositoryPreview: { findUnique: jest.fn().mockResolvedValue(preview) },
    repositoryReservation: { findFirst: jest.fn().mockResolvedValue(null) },
    ticket: { findUnique: jest.fn().mockResolvedValue(ticket) },
    ticketTechnicalDelivery: {
      findFirst: jest.fn().mockResolvedValue(delivery),
      findUnique: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const db = {
    ...tx,
    repositoryPreview: { findUnique: jest.fn().mockResolvedValue(preview) },
  };
  const assertAllowed = jest.fn().mockResolvedValue(undefined);
  const inspect = jest
    .fn()
    .mockResolvedValue({ ...snapshot, originalName: name, specialty: null });
  const send = jest.fn().mockResolvedValue('333');
  const prepareCreation = jest.fn().mockResolvedValue(send);
  const reconcileCreation = jest.fn().mockResolvedValue('333');
  const findByConfirmation = jest.fn().mockResolvedValue(null);
  const reserve = jest.fn().mockResolvedValue({ acquired: true, reservation });
  const recordCreated = jest.fn();
  const markLinked = jest.fn();
  const write = jest.fn().mockImplementation((id, actor, run) => run(tx));
  const service = new RepositoryConfirmationService(
    db as never,
    { assertAllowed } as never,
    { inspect } as never,
    { findByConfirmation, reserve, recordCreated, markLinked } as never,
    { prepareCreation, reconcileCreation } as never,
    { write } as never,
  );
  const controller = new RepositoryConfirmationController(service);
  const status = jest.fn();
  const run = (body: unknown = { confirmationId }) =>
    controller.confirm('ticket', 'delivery', body, user, { status });
  return {
    run,
    db,
    tx,
    assertAllowed,
    inspect,
    send,
    prepareCreation,
    reconcileCreation,
    findByConfirmation,
    reserve,
    recordCreated,
    markLinked,
    write,
    status,
  };
}
it('protege confirmação privada com os guards e sem cache', () => {
  const controller = RepositoryConfirmationController;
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
  const confirm = controller.prototype.confirm;
  expect(Reflect.getMetadata(PATH_METADATA, confirm)).toBe('confirm');
  expect(Reflect.getMetadata(HEADERS_METADATA, confirm)).toContainEqual({
    name: 'Cache-Control',
    value: 'private, no-store',
  });
});
it('prepara, revalida, reserva, envia uma vez e vincula sob o escopo do chamado', async () => {
  const {
    run,
    prepareCreation,
    assertAllowed,
    inspect,
    reserve,
    send,
    recordCreated,
    write,
    markLinked,
    tx,
    status,
  } = setup();
  await expect(run()).resolves.toEqual(destination);
  expect(status).toHaveBeenCalledWith(200);
  expect(prepareCreation).toHaveBeenCalledWith(preview);
  expect(inspect).toHaveBeenCalledWith('ticket', 'delivery', user, null);
  expect(reserve).toHaveBeenCalledWith(preview, tx);
  expect(send).toHaveBeenCalledTimes(1);
  expect(recordCreated).toHaveBeenCalledWith('reservation', '333');
  expect(write).toHaveBeenCalledWith('ticket', user, expect.any(Function));
  expect(markLinked).toHaveBeenCalledWith('reservation', tx);
  expect(assertAllowed).toHaveBeenCalledWith('ticket', user);
  expect(write).toHaveBeenCalledTimes(2);
  const order = [
    prepareCreation.mock.invocationCallOrder[0],
    inspect.mock.invocationCallOrder[0],
    write.mock.invocationCallOrder[0],
    reserve.mock.invocationCallOrder[0],
    send.mock.invocationCallOrder[0],
    recordCreated.mock.invocationCallOrder[0],
    write.mock.invocationCallOrder[1],
    markLinked.mock.invocationCallOrder[0],
  ];
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(tx.ticketTechnicalDelivery.updateMany).toHaveBeenCalledWith({
    where: expect.objectContaining({
      id: 'delivery',
      ticketId: 'ticket',
      organizationId: 'org',
      githubOwner: null,
      githubRepository: null,
    }),
    data: { githubOwner: owner, githubRepository: name },
  });
});
it('recusa entrada forjada, confirmação alheia, ausente, vencida ou permissão revogada', async () => {
  const { run, db, assertAllowed, send, prepareCreation } = setup();
  for (const body of [
    {},
    { confirmationId: 'bad' },
    { confirmationId, owner },
    { confirmationId, private: false },
  ])
    await expect(run(body)).rejects.toMatchObject({ status: 400 });
  for (const other of [
    null,
    { ...preview, userId: 'other' },
    { ...preview, ticketId: 'other' },
    { ...preview, deliveryId: 'other' },
    { ...preview, expiresAt: new Date(0) },
  ]) {
    db.repositoryPreview.findUnique.mockResolvedValueOnce(other);
    await expect(run()).rejects.toMatchObject({ status: 409 });
  }
  assertAllowed.mockRejectedValue(new ForbiddenException());
  await expect(run()).rejects.toMatchObject({ status: 403 });
  expect(prepareCreation).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it('não reserva em caso de indisponibilidade, novo candidato ou mudança nos dados exibidos', async () => {
  const { run, inspect, prepareCreation, reserve, send } = setup();
  prepareCreation.mockRejectedValueOnce(new ServiceUnavailableException());
  await expect(run()).rejects.toMatchObject({ status: 503 });
  inspect.mockRejectedValueOnce(new ConflictException());
  await expect(run()).rejects.toMatchObject({ status: 409 });
  for (const field of Object.keys(snapshot)) {
    inspect.mockResolvedValueOnce({ ...snapshot, [field]: 'changed' });
    await expect(run()).rejects.toMatchObject({ status: 409 });
  }
  expect(reserve).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it('recusa disputa de outro chamado e impede reenvio no duplo clique', async () => {
  const { run, reserve, send, reconcileCreation, status } = setup();
  reserve.mockResolvedValueOnce({
    acquired: false,
    reservation: { ...reservation, ticketId: 'other', confirmationId: 'other' },
  });
  await expect(run()).rejects.toMatchObject({ status: 409 });
  reserve.mockResolvedValueOnce({ acquired: false, reservation });
  reconcileCreation.mockResolvedValueOnce(null);
  await expect(run()).resolves.toEqual({ pending: true });
  expect(status).toHaveBeenCalledWith(202);
  expect(send).not.toHaveBeenCalled();
});
it('após timeout retoma pela reserva mesmo sem prévia e jamais reenvia', async () => {
  const {
    run,
    db,
    send,
    findByConfirmation,
    reconcileCreation,
    status,
    prepareCreation,
    reserve,
    markLinked,
  } = setup();
  send.mockRejectedValueOnce(new Error('timeout'));
  await expect(run()).resolves.toEqual({ pending: true });
  expect(status).toHaveBeenLastCalledWith(202);
  findByConfirmation.mockResolvedValue(reservation);
  db.repositoryPreview.findUnique.mockResolvedValue(null);
  reconcileCreation
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(null);
  await expect(run()).resolves.toEqual({ pending: true });
  await expect(run()).resolves.toEqual({ pending: true });
  await expect(run()).resolves.toEqual(destination);
  expect(status).toHaveBeenLastCalledWith(200);
  expect(send).toHaveBeenCalledTimes(1);
  expect(prepareCreation).toHaveBeenCalledTimes(1);
  expect(reserve).toHaveBeenCalledTimes(1);
  expect(markLinked).toHaveBeenCalledTimes(1);
});
it('uma reserva alheia não permite reconciliar ou consultar o destino', async () => {
  const { run, findByConfirmation, reconcileCreation, send } = setup();
  for (const field of ['userId', 'ticketId', 'deliveryId']) {
    findByConfirmation.mockResolvedValueOnce({
      ...reservation,
      [field]: 'other',
    });
    await expect(run()).rejects.toMatchObject({ status: 409 });
  }
  expect(reconcileCreation).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it('deixa pendente se a permissão ou o escopo mudarem após envio', async () => {
  for (const changed of ['role', 'desk', 'model', 'destination', 'write']) {
    const { run, send, assertAllowed, tx, markLinked } = setup();
    send.mockImplementationOnce(async () => {
      if (changed === 'role')
        assertAllowed.mockRejectedValue(new ForbiddenException());
      if (changed === 'desk')
        tx.ticket.findUnique.mockResolvedValue({
          ...ticket,
          serviceDeskId: 'other',
        });
      if (changed === 'model')
        tx.ticketTechnicalDelivery.findFirst.mockResolvedValue({
          ...delivery,
          type: { ...delivery.type, templateRepository: 'other' },
        });
      if (changed === 'destination')
        tx.ticketTechnicalDelivery.findFirst.mockResolvedValue({
          ...delivery,
          githubOwner: owner,
          githubRepository: 'snk-java-other-abc',
        });
      if (changed === 'write')
        tx.ticketTechnicalDelivery.updateMany.mockResolvedValue({ count: 0 });
      return '333';
    });
    await expect(run()).resolves.toEqual({ pending: true });
    if (changed !== 'write')
      expect(tx.ticketTechnicalDelivery.updateMany).not.toHaveBeenCalled();
    expect(markLinked).not.toHaveBeenCalled();
  }
});
it('recusa identidade remota divergente e retoma vínculo que falhou sem recriar', async () => {
  const {
    run,
    send,
    findByConfirmation,
    reconcileCreation,
    write,
    markLinked,
  } = setup();
  send.mockImplementationOnce(async () => {
    write.mockRejectedValueOnce(new Error('conflict'));
    return '333';
  });
  await expect(run()).resolves.toEqual({ pending: true });
  findByConfirmation.mockResolvedValue({
    ...reservation,
    state: 'created',
    remoteId: '333',
  });
  reconcileCreation.mockResolvedValueOnce('999');
  await expect(run()).resolves.toEqual({ pending: true });
  expect(markLinked).not.toHaveBeenCalled();
  await expect(run()).resolves.toEqual(destination);
  expect(send).toHaveBeenCalledTimes(1);
});
it('confirma novamente um destino já vinculado sem escrita e sem consulta remota', async () => {
  const { run, tx, findByConfirmation, send, reconcileCreation } = setup();
  findByConfirmation.mockResolvedValue({
    ...reservation,
    state: 'linked',
    remoteId: '333',
  });
  tx.ticketTechnicalDelivery.findFirst.mockResolvedValue({
    ...delivery,
    githubOwner: owner,
    githubRepository: name,
  });
  await expect(run()).resolves.toEqual(destination);
  expect(send).not.toHaveBeenCalled();
  expect(reconcileCreation).not.toHaveBeenCalled();
  expect(tx.ticketTechnicalDelivery.updateMany).not.toHaveBeenCalled();
});
it('retoma reserva do primeiro clique se o destino surgir durante a inspeção do segundo', async () => {
  const { run, inspect, findByConfirmation, reconcileCreation, reserve, send } =
    setup();
  findByConfirmation
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(reservation);
  inspect.mockRejectedValueOnce(new ConflictException());
  reconcileCreation.mockResolvedValueOnce(null);
  await expect(run()).resolves.toEqual({ pending: true });
  expect(reserve).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('não reserva nem envia se a exclusão venceu a corrida entre inspeção e lock do chamado', async () => {
  const { run, tx, write, reserve, send } = setup();
  write.mockImplementationOnce(async (id, actor, operation) => {
    tx.ticketTechnicalDelivery.findFirst.mockResolvedValue(null);
    return operation(tx);
  });
  await expect(run()).rejects.toMatchObject({ status: 404 });
  expect(reserve).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it('só envia após confirmação da transação da reserva', async () => {
  const { run, tx, write, reserve, send } = setup();
  write.mockImplementationOnce(async (id, actor, operation) => {
    await operation(tx);
    throw new Error('rollback');
  });
  await expect(run()).rejects.toThrow('rollback');
  expect(reserve).toHaveBeenCalledWith(preview, tx);
  expect(send).not.toHaveBeenCalled();
});

it('não envia se a prévia foi substituída enquanto conferia o GitHub', async () => {
  const { run, tx, send, reserve } = setup();
  Object.assign(tx, {
    repositoryPreview: { findUnique: jest.fn().mockResolvedValue(null) },
  });
  await expect(run()).rejects.toMatchObject({ status: 409 });
  expect(send).not.toHaveBeenCalled();
  expect(reserve).not.toHaveBeenCalled();
});
it('reserva e atualiza o nome editado antes do envio', async () => {
  const { run, tx, db, send, inspect, reserve } = setup();
  const edited = {
    ...preview,
    originalName: name,
    specialty: 'financeiro',
    name: 'snk-java-financeiro-abc',
  };
  const { id, expiresAt, ...next } = edited;
  db.repositoryPreview.findUnique.mockResolvedValue(edited);
  inspect.mockResolvedValue(next);
  reserve.mockResolvedValue({
    acquired: true,
    reservation: { ...reservation, name: edited.name },
  });
  send.mockRejectedValueOnce(new Error('timeout'));
  await expect(run()).resolves.toEqual({ pending: true });
  expect(tx.ticketTechnicalDelivery.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { repositoryName: edited.name, specialty: 'financeiro' },
    }),
  );
  expect(
    tx.ticketTechnicalDelivery.updateMany.mock.invocationCallOrder[0],
  ).toBeLessThan(send.mock.invocationCallOrder[0]);
});
