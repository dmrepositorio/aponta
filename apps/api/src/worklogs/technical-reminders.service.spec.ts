import { Role } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { DeskAccess } from '../service-desks/desk-access';
import { DEFAULT_GROUP_KEY } from '../permission-groups/default-permission-groups';
import { TechnicalRemindersService } from './technical-reminders.service';

const enabledFrom = new Date('2026-12-10T00:00:00Z');
const friday = {
  id: 'agenda',
  userId: 'tech',
  ticketId: 'ticket',
  startTime: new Date('2026-12-18T14:00:00-03:00'),
  endTime: new Date('2026-12-18T16:00:00-03:00'),
};
const monday = (hour: string) => new Date('2026-12-21T' + hour + ':00-03:00');
const serviceDesk = {
  businessHours: [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, startTime: '08:00', endTime: '12:00' },
    { weekday, startTime: '14:00', endTime: '18:00' },
  ]),
  holidays: [],
};
const ticket = {
  id: 'ticket',
  protocol: 'AP-1',
  serviceDeskId: 'desk',
  serviceDesk,
};
const tech = { id: 'tech', role: Role.AGENT, name: 'Ana' };
const manager = { id: 'mgr', role: Role.AGENT_MASTER, name: 'Caio' };
function scenario(rbac = false) {
  const flags = {
    isEnabled: jest.fn(() => true),
    isRbacPermissionOnly: () => rbac,
  };
  const permissions = {
    getEffectivePermissions: jest
      .fn()
      .mockResolvedValue(
        new Set([
          'VIEW_DESK_TICKETS',
          'VIEW_ASSIGNED_SERVICE_DESKS',
          'CREATE_EDIT_WORKLOGS',
        ]),
      ),
  };
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'ticket' }]),
    technicalReminderPolicy: {
      findUnique: jest.fn().mockResolvedValue({ enabledFrom }),
    },
    appointment: {
      findMany: jest.fn().mockResolvedValue([friday]),
      findFirst: jest
        .fn()
        .mockImplementation(async ({ where }) =>
          where.type === 'AGENDA' ? friday : null,
        ),
    },
    user: {
      findFirst: jest.fn().mockResolvedValue(tech),
      findMany: jest.fn().mockResolvedValue([manager]),
    },
    ticket: { findFirst: jest.fn().mockResolvedValue(ticket) },
  };
  const sent = new Set<string>();
  const notifications = {
    notifyOnce: jest.fn(
      async (_tx: unknown, ids: string[], _msg: unknown, key: string) => {
        const before = sent.size;
        for (const id of ids) sent.add(id + '-' + key);
        return sent.size - before;
      },
    ),
  };
  const transaction = jest.fn(async (fn) => fn(db));
  const service = new TechnicalRemindersService(
    { ...db, $transaction: transaction } as never,
    flags as never,
    notifications as never,
    new ScopeAccess(flags as never, permissions as never),
    new DeskAccess(flags as never, permissions as never),
  );
  return { service, db, flags, notifications, sent, transaction, permissions };
}

describe('Pendência do primeiro apontamento #1067', () => {
  it.each([false, true])(
    '4 e 8 horas úteis independentes, sem duplicar na repetição e concorrência (RBAC %s)',
    async (mode) => {
      const { service, notifications, db, transaction } = scenario(mode);
      expect(await service.run(monday('09:59'))).toBe(0);
      expect(await service.run(monday('10:00'))).toBe(1);
      expect(notifications.notifyOnce).toHaveBeenCalledWith(
        db,
        ['tech'],
        expect.objectContaining({
          type: 'WORKLOG_FIRST_MISSING',
          link: '/tickets/ticket',
        }),
        expect.stringContaining(friday.endTime.toISOString()),
      );
      expect(await service.run(monday('15:59'))).toBe(0);
      const counts = await Promise.all([
        service.run(monday('16:00')),
        service.run(monday('16:00')),
      ]);
      expect(counts.reduce((a, b) => a + b, 0)).toEqual(1);
      expect(notifications.notifyOnce).toHaveBeenCalledWith(
        db,
        ['mgr'],
        expect.objectContaining({ type: 'WORKLOG_FIRST_MISSING' }),
        expect.stringContaining('tech'),
      );
      expect(transaction).toHaveBeenCalled();
      const managerFilter = JSON.stringify(
        db.user.findMany.mock.calls[0][0].where,
      );
      expect(managerFilter).toContain('desk');
      expect(managerFilter).toContain(
        mode ? DEFAULT_GROUP_KEY[Role.AGENT_MASTER] : 'AGENT_MASTER',
      );
      expect(managerFilter).toContain('"active":true');
    },
  );
  it('filtra o lote pelo corte, revalida o chamado e não exige estimativa prévia', async () => {
    const { service, db } = scenario();
    expect(await service.run(monday('10:00'))).toBe(1);
    expect(db.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: expect.any(Number),
        where: expect.objectContaining({
          type: 'AGENDA',
          createdAt: { gte: enabledFrom },
        }),
      }),
    );
    const filter = JSON.stringify(db.ticket.findFirst.mock.calls[0][0].where);
    for (const field of [
      'CLOSED',
      'RESOLVED',
      'worklogs',
      'preAppointments',
      'technicalEstimate',
      'startedAt',
      'voidedAt',
      'listedGroupsOnly',
    ])
      expect(filter).toContain(field);
    expect(db.$queryRaw).toHaveBeenCalled();
  });
  it('novo trabalho entre as etapas suprime o aviso ao gestor', async () => {
    const { service, db, notifications } = scenario();
    await service.run(monday('10:00'));
    db.ticket.findFirst.mockResolvedValue(null);
    await service.run(monday('16:00'));
    expect(notifications.notifyOnce).toHaveBeenCalledTimes(1);
  });
  it('reagendamento desloca os dois avisos e troca a chave', async () => {
    const { service, db, notifications } = scenario();
    await service.run(monday('10:00'));
    db.appointment.findFirst.mockImplementation(async ({ where }) =>
      where.type === 'AGENDA' ? { ...friday, endTime: monday('12:00') } : null,
    );
    expect(await service.run(monday('16:00'))).toBe(0);
    expect(await service.run(monday('18:00'))).toBe(1);
    expect(notifications.notifyOnce).toHaveBeenCalledTimes(2);
  });
  it.each([
    'outra agenda',
    'ausência',
    'cliente',
    'sem acesso',
    'sem política',
    'flag',
  ])('silencia quando há %s', async (reason) => {
    const { service, db, notifications, flags, permissions } = scenario(true);
    if (reason === 'flag') flags.isEnabled.mockReturnValue(false);
    if (reason === 'sem política')
      db.technicalReminderPolicy.findUnique.mockResolvedValue(null);
    if (reason === 'sem acesso')
      permissions.getEffectivePermissions.mockResolvedValue(new Set());
    if (reason === 'cliente')
      db.user.findFirst.mockResolvedValue({ ...tech, role: Role.CLIENT });
    if (reason === 'outra agenda')
      db.appointment.findFirst.mockResolvedValue({ ...friday, id: 'nova' });
    if (reason === 'ausência')
      db.appointment.findFirst.mockImplementation(async ({ where }) =>
        where.type === 'AGENDA' ? friday : { id: 'ferias' },
      );
    expect(await service.run(monday('16:00'))).toBe(0);
    expect(notifications.notifyOnce).not.toHaveBeenCalled();
  });
});
