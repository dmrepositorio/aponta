import { ConflictException } from '@nestjs/common';
import { RepositoryReservationService } from './repository-reservation.service';
const preview = {
  id: 'confirmation',
  originalName: 'snk-java-abc',
  specialty: null,
  userId: 'agent',
  ticketId: 'ticket',
  deliveryId: 'delivery',
  organizationId: 'org',
  serviceDeskId: 'desk',
  typeId: 'type',
  owner: 'DM',
  name: 'snk-Java-ABC',
  template: 'modelo-java',
  templateId: '24',
  installationId: '42',
  expiresAt: new Date(Date.now() + 600000),
};
const {
  id: confirmationId,
  expiresAt,
  originalName,
  specialty,
  ...snapshot
} = preview;
const owner = 'dm';
const name = 'snk-java-abc';
const pending = {
  ...snapshot,
  confirmationId,
  owner,
  name,
  id: 'reservation',
  state: 'pending',
  createdAt: new Date(),
  remoteId: null,
};
function setup() {
  const repositoryReservation = {
    createMany: jest.fn().mockResolvedValue({ count: 1 }),
    findUnique: jest.fn().mockResolvedValue(pending),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const service = new RepositoryReservationService({
    repositoryReservation,
  } as never);
  return {
    repositoryReservation,
    service,
    tx: { repositoryReservation } as never,
  };
}
it('disputa a chave normalizada por inserção atômica sem leitura prévia nem atualização da tentativa original', async () => {
  const { service, repositoryReservation: db, tx } = setup();
  db.createMany
    .mockResolvedValueOnce({ count: 1 })
    .mockResolvedValueOnce({ count: 0 });
  const other = {
    ...preview,
    owner,
    name,
    id: 'other',
    deliveryId: 'another',
    ticketId: 'other-ticket',
  };
  const results = await Promise.all([
    service.reserve(preview, tx),
    service.reserve(other, tx),
  ]);
  expect(results).toEqual([
    { acquired: true, reservation: pending },
    { acquired: false, reservation: pending },
  ]);
  expect(db.createMany.mock.invocationCallOrder[0]).toBeLessThan(
    db.findUnique.mock.invocationCallOrder[0],
  );
  expect(db.createMany).toHaveBeenCalledWith({
    data: [{ ...snapshot, owner, name, confirmationId }],
    skipDuplicates: true,
  });
  expect(db.findUnique).toHaveBeenCalledWith({
    where: { owner_name: { owner, name } },
  });
  expect(db.updateMany).not.toHaveBeenCalled();
});
it('mantém uma tentativa incerta sem prazo de liberação e permite procurá-la pelo destino ou pela confirmação', async () => {
  const { service, repositoryReservation: db, tx } = setup();
  db.createMany.mockResolvedValue({ count: 0 });
  await expect(service.reserve(preview, tx)).resolves.toEqual({
    acquired: false,
    reservation: pending,
  });
  await expect(service.find(' DM ', ' SNK-JAVA-ABC ')).resolves.toEqual(
    pending,
  );
  await expect(service.findByConfirmation(confirmationId)).resolves.toEqual(
    pending,
  );
  expect(db.findUnique).toHaveBeenLastCalledWith({ where: { confirmationId } });
  expect(db.findUnique).toHaveBeenCalledWith({
    where: { owner_name: { owner, name } },
  });
  expect(db.updateMany).not.toHaveBeenCalled();
});
it('não libera criação para prévia expirada nem para conflito sem reserva correspondente', async () => {
  const { service, repositoryReservation: db, tx } = setup();
  await expect(
    service.reserve({ ...preview, expiresAt: new Date(0) }, tx),
  ).rejects.toThrow(ConflictException);
  expect(db.createMany).not.toHaveBeenCalled();
  db.createMany.mockResolvedValueOnce({ count: 0 });
  db.findUnique.mockResolvedValueOnce(null);
  await expect(service.reserve(preview, tx)).rejects.toThrow(ConflictException);
});
it('grava o identificador uma só vez e não regride um vínculo já concluído', async () => {
  const { service, repositoryReservation: db } = setup();
  await service.recordCreated(pending.id, '123');
  expect(db.updateMany).toHaveBeenCalledWith({
    where: { id: pending.id, state: 'pending', remoteId: null },
    data: { state: 'created', remoteId: '123' },
  });
  db.updateMany.mockResolvedValue({ count: 0 });
  db.findUnique.mockResolvedValue({
    ...pending,
    state: 'linked',
    remoteId: '123',
  });
  await expect(
    service.recordCreated(pending.id, '123'),
  ).resolves.toBeUndefined();
  await expect(service.recordCreated(pending.id, '456')).rejects.toThrow(
    ConflictException,
  );
  await expect(service.recordCreated(pending.id, '')).rejects.toThrow(
    ConflictException,
  );
});
it('conclui no mesmo contexto transacional do vínculo e rejeita reserva pendente', async () => {
  const { service, repositoryReservation: db } = setup();
  const updateMany = jest
    .fn()
    .mockResolvedValueOnce({ count: 1 })
    .mockResolvedValueOnce({ count: 0 });
  const tx = { repositoryReservation: { updateMany } } as never;
  await service.markLinked(pending.id, tx);
  expect(updateMany).toHaveBeenCalledWith({
    where: {
      id: pending.id,
      state: { in: ['created', 'linked'] },
      remoteId: { not: null },
    },
    data: { state: 'linked' },
  });
  expect(db.updateMany).not.toHaveBeenCalled();
  await expect(service.markLinked(pending.id, tx)).rejects.toThrow(
    ConflictException,
  );
});

it('insere e consulta a reserva na mesma transação que bloqueia o chamado', async () => {
  const { service, repositoryReservation: outside } = setup();
  const { tx, repositoryReservation: inside } = setup();
  await service.reserve(preview, tx);
  expect(inside.createMany).toHaveBeenCalledTimes(1);
  expect(inside.findUnique).toHaveBeenCalledTimes(1);
  expect(outside.createMany).not.toHaveBeenCalled();
  expect(outside.findUnique).not.toHaveBeenCalled();
});
