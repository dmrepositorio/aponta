import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { WorklogsService } from './worklogs.service';

const actor = { id: 'author', role: Role.AGENT };
const beginning = new Date('2026-12-28T13:00:00Z');
const entry = { ticketId: 'ticket', authorId: actor.id };
function scenario(enabled = true) {
  const pre = {
    ...entry,
    id: 'timer',
    beginning,
    ending: new Date('2026-12-28T14:00:00Z'),
  };
  const work = {
    ...entry,
    id: 'manual',
    minutes: 30,
    startTime: beginning,
    valuationSnapshot: { version: 2 },
    valueCents: 99999,
  };
  const db = {
    ticket: { findUnique: jest.fn().mockResolvedValue({ id: 'ticket' }) },
    worklog: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(work),
      update: jest.fn().mockResolvedValue({
        ...work,
        voidedBy: actor.id,
        voidedAt: new Date(),
      }),
      delete: jest.fn().mockResolvedValue(work),
    },
    preAppointment: {
      findUnique: jest.fn().mockResolvedValue(pre),
      delete: jest.fn().mockResolvedValue(pre),
    },
    ticketAudit: { create: jest.fn() },
    $queryRaw: jest.fn(),
    ticketAttachment: {
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const prisma = { ...db, $transaction: jest.fn(async (fn) => fn(db)) };
  const permissions = {
    canViewTicketValues: jest.fn().mockResolvedValue(false),
    canEditWorklogStartTime: jest.fn().mockResolvedValue(false),
  };
  const flags = {
    isEnabled: (key: string) => enabled && key === 'technical-estimates',
    isRbacPermissionOnly: () => false,
  };
  const service = new WorklogsService(
    prisma as never,
    null as never,
    null as never,
    permissions as never,
    flags as never,
    null as never,
  );
  return { db, service, work, pre };
}

describe('Cancelamento técnico #1065', () => {
  it('anula e audita uma única vez, sem expor valores ou alterar o marco', async () => {
    const { service, db, work } = scenario();
    await service.delete('ticket', work.id, actor);
    db.worklog.findUnique.mockResolvedValue({ ...work, voidedAt: new Date() });
    await service.delete('ticket', work.id, actor);
    expect(db.worklog.update).toHaveBeenCalledTimes(1);
    expect(db.worklog.delete).not.toHaveBeenCalled();
    expect(db.ticketAudit.create).toHaveBeenCalledTimes(1);
    const audit = db.ticketAudit.create.mock.calls[0][0].data;
    expect(audit).toMatchObject({
      ticketId: 'ticket',
      userId: actor.id,
      action: 'WORKLOG_CANCELLED',
      prevVal: work.id,
    });
    expect(JSON.parse(audit.newVal)).toEqual({
      authorId: actor.id,
      startTime: beginning.toISOString(),
      minutes: 30,
    });
    expect(db.$queryRaw).toHaveBeenCalled();
  });
  it('registra a duração do pré excluído uma única vez', async () => {
    const { service, db, pre } = scenario();
    db.worklog.findUnique.mockResolvedValue(null);
    await service.deletePreAppointment('ticket', pre.id, actor);
    db.preAppointment.findUnique.mockResolvedValue(null);
    await expect(
      service.deletePreAppointment('ticket', pre.id, actor),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(db.ticketAudit.create).toHaveBeenCalledTimes(1);
    const audit = db.ticketAudit.create.mock.calls[0][0].data;
    expect(audit).toMatchObject({
      ticketId: 'ticket',
      userId: actor.id,
      action: 'PRE_APPOINTMENT_CANCELLED',
      prevVal: pre.id,
    });
    expect(JSON.parse(audit.newVal)).toEqual({
      authorId: actor.id,
      startTime: beginning.toISOString(),
      minutes: 60,
    });
    expect(db.$queryRaw).toHaveBeenCalled();
  });
  it('limpar um pré já convertido não equivale a cancelar o trabalho', async () => {
    const { service, db, pre } = scenario();
    await service.deletePreAppointment('ticket', pre.id, actor);
    expect(db.preAppointment.delete).toHaveBeenCalledTimes(1);
    expect(db.ticketAudit.create).not.toHaveBeenCalled();
  });
  it('revalida bloqueio do cronômetro após a trava', async () => {
    const { service, db, pre } = scenario();
    db.preAppointment.findUnique
      .mockResolvedValueOnce(pre)
      .mockResolvedValue({ ...pre, lockedReason: 'LIMIT' });
    await expect(
      service.deletePreAppointment('ticket', pre.id, actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.ticketAudit.create).not.toHaveBeenCalled();
    expect(db.preAppointment.delete).not.toHaveBeenCalled();
  });
  it('a flag desligada conserva exclusões legadas sem auditoria adicional', async () => {
    const { service, db, pre, work } = scenario(false);
    db.worklog.findUnique.mockResolvedValue({
      ...work,
      valuationSnapshot: null,
    });
    await service.delete('ticket', work.id, actor);
    await service.deletePreAppointment('ticket', pre.id, actor);
    expect(db.worklog.delete).toHaveBeenCalledTimes(1);
    expect(db.preAppointment.delete).toHaveBeenCalledTimes(1);
    expect(db.ticketAudit.create).not.toHaveBeenCalled();
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
});
