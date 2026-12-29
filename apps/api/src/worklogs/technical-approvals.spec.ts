import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { DeskAccess } from '../service-desks/desk-access';
import { WorklogApprovalsService } from './worklog-approvals.service';

const manager = {
  id: 'mgr',
  role: Role.AGENT_MASTER,
  email: 'mgr@example.test',
};
const client = {
  id: 'client',
  role: Role.CLIENT_MASTER,
  email: 'client@example.test',
};
const friday = new Date('2026-12-18T14:00:00-03:00');
const ticket = { protocol: 'teste', title: 'Chamado' };
const pending = {
  id: 'w',
  ticketId: 't',
  authorId: 'a',
  approvalRequestedBy: 'requester',
  approvalType: 'LANCAMENTO',
  approvalStatus: 'PENDING',
  ticket,
  author: { id: 'a', name: 'Ana', email: 'a@example.test' },
  startTime: friday,
  minutes: 120,
};

function scenario(permissionOnly: boolean) {
  const permissions = {
    hasPermission: jest.fn(
      async (_id: string, key: string) => key === 'APPROVE_WORKLOG_ENTRY',
    ),
    usersWithPermission: jest.fn(),
    getEffectivePermissions: jest
      .fn()
      .mockResolvedValue(
        new Set(['VIEW_DESK_TICKETS', 'VIEW_ASSIGNED_SERVICE_DESKS']),
      ),
  };
  const flags = {
    isEnabled: (key: string) => key === 'technical-estimates',
    isRbacPermissionOnly: () => permissionOnly,
  };
  const db = {
    worklog: {
      findMany: jest.fn().mockResolvedValue([pending]),
      findUnique: jest.fn().mockResolvedValue(pending),
      findFirst: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    ticket: {
      findUnique: jest.fn().mockResolvedValue(ticket),
      update: jest.fn(),
    },
    user: { findMany: jest.fn() },
    appointment: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          {
            id: 'ag',
            type: 'AGENDA',
            userId: 'a',
            ticketId: 't',
            startTime: friday,
            endTime: new Date(friday.getTime() + 7200000),
          },
        ]),
    },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    businessHour: { findMany: jest.fn().mockResolvedValue([]) },
    technicalEstimate: {
      findUnique: jest
        .fn()
        .mockResolvedValue({
          startedAt: null,
          minutes: 240,
          ticket: { serviceDeskId: 'desk' },
        }),
      update: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };
  const transaction = jest.fn(async (fn) => fn(db));
  const mail = { sendEmail: jest.fn() };
  const notifications = { notify: jest.fn() };
  const service = new WorklogApprovalsService(
    { ...db, $transaction: transaction } as never,
    permissions as never,
    mail as never,
    notifications as never,
    flags as never,
    new ScopeAccess(flags as never, permissions as never),
    new DeskAccess(flags as never, permissions as never),
  );
  return { service, db, permissions, mail, notifications, transaction };
}

describe.each([true, false])(
  'Liberação #1066 RBAC por permissão %s',
  (mode) => {
    it('cliente com chave não lista nem decide liberações', async () => {
      const { service, db } = scenario(mode);
      await expect(service.list(client)).resolves.toEqual([]);
      await expect(service.approve('w', client)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(service.reject('w', 'teste', client)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(db.worklog.updateMany).not.toHaveBeenCalled();
    });
    it('usa o escopo de chamado e mesa para listar e decidir, inclusive a trava de grupos listados', async () => {
      const { service, db } = scenario(mode);
      await service.list(manager);
      const where = db.worklog.findMany.mock.calls[0][0].where;
      expect(where.ticket).toBeDefined();
      expect(JSON.stringify(where.ticket)).toContain('listedGroupsOnly');
      expect(JSON.stringify(where.ticket)).toContain(manager.id);
      db.worklog.findUnique.mockResolvedValue(null);
      await expect(service.approve('w', manager)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(db.worklog.findUnique.mock.calls[0][0].where.ticket).toEqual(
        where.ticket,
      );
      expect(db.worklog.updateMany).not.toHaveBeenCalled();
    });
    it('aprova em transação com o início real e rejeita a concorrência com o cancelamento', async () => {
      const { service, db, transaction } = scenario(mode);
      await service.approve('w', manager);
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(db.worklog.updateMany.mock.calls[0][0].where).toMatchObject({
        id: 'w',
        voidedAt: null,
        approvalStatus: 'PENDING',
        ticket: expect.any(Object),
      });
      expect(db.technicalEstimate.update).toHaveBeenCalledWith({
        where: { ticketId: 't' },
        data: { startedAt: friday },
      });
      expect(db.ticket.update).toHaveBeenCalledWith({
        where: { id: 't' },
        data: { resolveDeadline: new Date('2026-12-18T18:00:00-03:00') },
      });
      db.worklog.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.approve('w', manager)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(db.ticket.update).toHaveBeenCalledTimes(1);
    });
    it('recusa exige motivo, protege contra cancelamento e não inicia SLA', async () => {
      const { service, db, transaction } = scenario(mode);
      await service.reject('w', '  cliente ausente ', manager);
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(db.worklog.updateMany.mock.calls[0][0]).toMatchObject({
        where: { voidedAt: null },
        data: {
          approvalStatus: 'REJECTED',
          approvalDecisionNote: 'cliente ausente',
          voidedBy: manager.id,
        },
      });
      expect(db.ticket.update).not.toHaveBeenCalled();
    });
    it('preserva a chave do tipo e não permite decisão própria ou em nome de outro', async () => {
      const { service, db, permissions } = scenario(mode);
      for (const id of ['a', 'requester'])
        await expect(
          service.approve('w', { ...manager, id }),
        ).rejects.toBeInstanceOf(ForbiddenException);
      permissions.hasPermission.mockResolvedValue(false);
      await expect(service.approve('w', manager)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(db.worklog.updateMany).not.toHaveBeenCalled();
    });
    it('filtra os destinatários da notificação de pendência também no e-mail', async () => {
      const { service, db, permissions, mail, notifications } = scenario(mode);
      const candidates = [
        manager,
        client,
        ...['otherDesk', 'a', 'requester'].map((id) => ({
          ...manager,
          id,
          email: id + '@example.test',
        })),
      ];
      permissions.usersWithPermission.mockResolvedValue(candidates);
      db.user.findMany.mockResolvedValue(candidates);
      db.worklog.findFirst.mockImplementation(async ({ where }) =>
        JSON.stringify(where.ticket).includes(manager.id) ? pending : null,
      );
      await service.notifyPending(pending);
      expect(mail.sendEmail).toHaveBeenCalledTimes(1);
      expect(mail.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({ to: manager.email }),
      );
      expect(notifications.notify).toHaveBeenCalledWith(
        [manager.id],
        expect.any(Object),
      );
    });
  },
);

it('o escopo exclusivo de solicitante não habilita liberações de terceiros', async () => {
  const { service, permissions } = scenario(true);
  permissions.getEffectivePermissions.mockResolvedValue(
    new Set(['VIEW_OWN_TICKETS', 'VIEW_ALL_SERVICE_DESKS']),
  );
  await expect(service.list(manager)).resolves.toEqual([]);
});
