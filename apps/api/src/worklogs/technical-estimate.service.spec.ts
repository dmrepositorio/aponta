import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { TechnicalEstimateService } from './technical-estimate.service';

const agent = { id: 'agent', role: Role.AGENT };
const manager = { id: 'manager', role: Role.AGENT_MASTER };
const deadline = new Date('2027-01-12T10:00:00Z');
const existing = {
  minutes: 480,
  startedAt: null,
  originalDeadline: deadline,
  history: [],
};
function scenario(hasEstimate = false) {
  const row = {
    id: 't',
    agentId: agent.id,
    serviceDeskId: 'desk',
    serviceDesk: { listedGroupsOnly: false, agents: [], agentGroups: [] },
    resolveDeadline: deadline,
    technicalEstimate: hasEstimate ? existing : null,
  };
  const ticket = {
    update: jest.fn(),
    findFirst: jest.fn().mockResolvedValue(row),
  };
  const lock = jest.fn().mockResolvedValue([{ id: 't' }]);
  const create = jest.fn().mockResolvedValue(existing);
  const update = jest.fn().mockResolvedValue({ ...existing, minutes: 360 });
  const db = {
    worklog: { groupBy: jest.fn().mockResolvedValue([]) },
    ticket,
    businessHour: { findMany: jest.fn().mockResolvedValue([]) },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: lock,
    technicalEstimate: { create, update },
    user: { findFirst: jest.fn().mockResolvedValue({ name: 'Autor' }) },
  };
  const prisma = { ...db, $transaction: jest.fn(async (action) => action(db)) };
  const flags = {
    isEnabled: jest.fn(() => true),
    isRbacPermissionOnly: jest.fn(() => false),
  };
  const scope = {
    ticketWhere: jest.fn().mockResolvedValue({ serviceDesk: { OR: [{}] } }),
    serviceDeskWhere: jest.fn().mockResolvedValue({ id: 'desk' }),
  };
  const desks = { resolve: jest.fn().mockResolvedValue({ scope: 'ASSIGNED' }) };
  const service = new TechnicalEstimateService(
    prisma as never,
    flags as never,
    scope as never,
    desks as never,
  );
  return { service, row, flags, scope, desks, db, lock, create, update };
}
describe('Estimativa técnica #1063', () => {
  it('somente o responsável inicia a previsão e o registro é auditado', async () => {
    const { service, create, lock } = scenario();
    await expect(service.read('t', agent)).resolves.toMatchObject({
      minutes: null,
      canCreate: true,
      canRevise: false,
      history: [],
    });
    await expect(service.create('t', manager, 480)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await service.create('t', agent, 480);
    expect(lock).toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ticketId: 't',
          minutes: 480,
          originalDeadline: deadline,
          history: {
            create: expect.objectContaining({
              authorId: agent.id,
              minutes: 480,
              previousMinutes: null,
            }),
          },
        }),
      }),
    );
  });
  it('uma segunda gravação não sobrescreve a previsão, mesmo após troca de responsável', async () => {
    const { service, row, create, update } = scenario(true);
    row.agentId = 'novo';
    await expect(
      service.create('t', { ...agent, id: 'novo' }, 360),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
  it.each([0, -1, 1.5, 525601])(
    'rejeita minutos inválidos %i',
    async (minutes) => {
      const { service } = scenario();
      await expect(service.create('t', agent, minutes)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    },
  );
  it('a revisão exige motivo e mantém autor, prazos e minutos anteriores', async () => {
    const { service, update } = scenario(true);
    await expect(
      service.revise('t', manager, 360, '   '),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.revise('t', manager, 360, '  correção  ');
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          minutes: 360,
          history: {
            create: expect.objectContaining({
              previousMinutes: 480,
              minutes: 360,
              reason: 'correção',
              authorId: manager.id,
              previousDeadline: deadline,
              resolveDeadline: deadline,
            }),
          },
        }),
      }),
    );
  });
  it('administrador sem vínculo de gerente não revisa', async () => {
    const { service, update } = scenario(true);
    await expect(
      service.revise('t', { id: 'admin', role: Role.ADMIN }, 360, 'ajuste'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });
  it('o modo exclusivo confere o vínculo de gerente inclusive para administradores', async () => {
    const { service, flags, db } = scenario(true);
    flags.isRbacPermissionOnly.mockReturnValue(true);
    db.user.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.revise('t', manager, 360, 'ajuste'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    db.user.findFirst.mockResolvedValue({ name: 'Gerente', id: 'admin' });
    await expect(
      service.read('t', { id: 'admin', role: Role.ADMIN }),
    ).resolves.toMatchObject({ canRevise: true });
  });
  it('consulta aplica simultaneamente os filtros de chamado e mesa', async () => {
    const { service, db } = scenario(true);
    db.ticket.findFirst.mockResolvedValue(null);
    await expect(service.read('t', agent)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(db.ticket.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 't',
      AND: [{ serviceDesk: { OR: [{}] } }, { serviceDesk: { id: 'desk' } }],
    });
  });
  it('escopo de organização ou solicitante não expõe o histórico interno', async () => {
    const { service, scope, desks } = scenario(true);
    scope.ticketWhere.mockResolvedValue({ requesterId: agent.id });
    await expect(service.read('t', agent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    scope.ticketWhere.mockResolvedValue({});
    desks.resolve.mockResolvedValue({ scope: 'ORGANIZATION' });
    await expect(service.read('t', agent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it('impede revisão de gerente não vinculado em mesa restrita', async () => {
    const { service, row, update } = scenario(true);
    row.serviceDesk.listedGroupsOnly = true;
    await expect(
      service.revise('t', manager, 120, 'ajuste'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });
  it('impede revisão sem previsão inicial e oculta a criação de outro consultor', async () => {
    const { service } = scenario();
    await expect(service.read('t', manager)).resolves.toMatchObject({
      canCreate: false,
      canRevise: false,
    });
    await expect(
      service.revise('t', manager, 120, 'ajuste'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('nega clientes mesmo que tenham a chave de apontamentos', async () => {
    const { service, db } = scenario(true);
    await expect(
      service.read('t', { id: 'client', role: Role.CLIENT_MASTER }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  });
  it('a atribuição é verificada novamente após a trava do chamado', async () => {
    const { service, db, row, create } = scenario();
    db.ticket.findFirst
      .mockResolvedValueOnce({ id: 't' })
      .mockResolvedValueOnce({ ...row, agentId: 'outro' });
    await expect(service.create('t', agent, 45)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(create).not.toHaveBeenCalled();
  });
  it('chave desligada impede consulta e escrita', async () => {
    const { service, flags, db } = scenario();
    flags.isEnabled.mockReturnValue(false);
    await expect(service.read('t', agent)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.create('t', agent, 480)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  });

  it('recalcula desde o marco original e registra os dois prazos na revisão', async () => {
    const { db, row, service, update } = scenario(true);
    const startedAt = new Date('2026-12-18T14:00:00-03:00');
    db.ticket.findFirst.mockResolvedValue({
      ...row,
      technicalEstimate: { ...existing, startedAt },
    });
    await service.revise('t', manager, 90, 'novo escopo');
    const resolveDeadline = new Date('2026-12-18T15:30:00-03:00');
    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: 't' },
      data: { resolveDeadline },
    });
    expect(update.mock.calls[0][0].data.history.create).toMatchObject({
      previousDeadline: deadline,
      resolveDeadline,
    });
  });
});

describe('Consumo compartilhado #1065', () => {
  it('soma o chamado inteiro e identifica a parcela provisória dentro do total', async () => {
    const { service, db } = scenario(true);
    db.worklog.groupBy.mockResolvedValue([
      { approvalStatus: null, _sum: { minutes: 120 } },
      { approvalStatus: 'APPROVED', _sum: { minutes: 60 } },
      { approvalStatus: 'PENDING', _sum: { minutes: 30 } },
    ]);
    expect(await service.read('t', agent)).toMatchObject({
      consumedMinutes: 210,
      pendingMinutes: 30,
    });
    expect(db.worklog.groupBy).toHaveBeenCalledWith({
      by: ['approvalStatus'],
      where: { ticketId: 't', voidedAt: null },
      _sum: { minutes: true },
    });
  });
  it('não consome horas sem lançamentos ou em caso de recusa', async () => {
    const { service, db } = scenario(true);
    db.worklog.groupBy.mockResolvedValueOnce([
      { approvalStatus: 'REJECTED', _sum: { minutes: 120 } },
    ]);
    for (const user of [agent, manager]) {
      expect(await service.read('t', user)).toMatchObject({
        consumedMinutes: 0,
        pendingMinutes: 0,
      });
    }
  });
});
