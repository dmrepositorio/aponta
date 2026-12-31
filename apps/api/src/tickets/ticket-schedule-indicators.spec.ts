import { Role, TicketStatus } from '@prisma/client';
import { AgendaAccess } from '../agenda/agenda-access';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { findTickets } from './ticket-list-query';

const at = (h: number) => new Date(Date.UTC(2026, 1, 1, h));
const visit = (ticketId: string, start: number, end: number, userId = 'a') => ({
  ticketId,
  userId,
  startTime: at(start),
  endTime: at(end),
});
function ticket(id: string, agentId: string | null = 'a') {
  return {
    id,
    agentId,
    createdAt: at(8),
    resolveDeadline: at(14),
    responseDeadline: null,
    slaAccumulatedPauseTime: 0,
    slaPausedAt: null,
    status: TicketStatus.OPEN,
  };
}
function scheduledPage(tickets: ReturnType<typeof ticket>[], held?: string[]) {
  const findMany = jest.fn().mockResolvedValue([]);
  const { ctx } = fakeTicketOperationContext({
    ticket: {
      findMany: jest.fn().mockResolvedValue(tickets),
      count: jest.fn().mockResolvedValue(tickets.length),
    },
    appointment: { findMany },
  });
  const flags = {
    isRbacPermissionOnly: () => !!held,
    isEnabled: () => false,
  } as unknown as FeatureFlagsService;
  const permissions = {
    hasPermission: async (_id: string, key: string) =>
      held?.includes(key) ?? true,
    getEffectivePermissions: async () => new Set(held),
  } as unknown as PermissionsService;
  Object.assign(ctx, {
    flags,
    permissions,
    agendaAccess: new AgendaAccess(flags, permissions),
    scope: new ScopeAccess(flags, permissions),
  });
  const run = async (role: Role = Role.AGENT_MASTER, overdue = false) => {
    const result = await findTickets(
      ctx,
      { includeIndicators: 'true', overdue: overdue ? 'true' : 'false' },
      { ...ticketOperationAdmin, role, id: 'manager', organizationId: 'org' },
    );
    return result.data.map((t) => t.indicators?.internal);
  };
  return { run, findMany };
}

describe('agenda autorizada do responsável (#1093)', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(at(12));
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('prioriza agenda em curso, próxima e encerrada e não expõe o compromisso', async () => {
    const { run, findMany } = scheduledPage([
      ticket('now'),
      ticket('next'),
      ticket('old'),
      ticket('empty'),
      ticket('unassigned', null),
    ]);
    findMany.mockResolvedValue([
      visit('now', 12, 14),
      visit('now', 15, 16),
      visit('next', 10, 12),
      visit('next', 13, 14),
      visit('old', 11, 12),
      visit('empty', 10, 13, 'former'),
    ]);
    const states = await run();
    expect(states.slice(0, 4)).toMatchObject([
      { schedule: 'CURRENT' },
      { schedule: 'UPCOMING' },
      { schedule: 'ENDED' },
      { schedule: 'NONE' },
    ]);
    expect(states[4]).not.toHaveProperty('schedule');
    expect(findMany.mock.calls[0][0].select).toEqual({
      ticketId: true,
      userId: true,
      startTime: true,
      endTime: true,
    });
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      type: 'AGENDA',
      ticket: { is: { serviceDesk: expect.anything() } },
    });
  });
  it.each([1, 20])(
    'consulta somente uma vez para %i chamados da página',
    async (size) => {
      const { run, findMany } = scheduledPage(
        Array.from({ length: size }, (_, i) => ticket('t' + i)),
        [
          'VIEW_ALL_TICKETS',
          'VIEW_ALL_SCHEDULES',
          'VIEW_ALL_APPOINTMENTS',
          'VIEW_OTHER_USERS_APPOINTMENTS',
        ],
      );
      await run();
      expect(findMany).toHaveBeenCalledTimes(1);
      expect(findMany.mock.calls[0][0].where.OR).toHaveLength(size);
    },
  );
  it.each([Role.CLIENT, Role.CLIENT_MASTER])(
    'bloqueia solicitante %s mesmo com parâmetros ampliados',
    async (role) => {
      const { run, findMany } = scheduledPage(
        [ticket('t')],
        ['VIEW_ALL_TICKETS', 'VIEW_ALL_SCHEDULES', 'VIEW_ALL_APPOINTMENTS'],
      );
      expect(await run(role)).toEqual([undefined]);
      expect(findMany).not.toHaveBeenCalled();
    },
  );
  it('não transforma acesso parcial à agenda de outro atendente em Sem agenda', async () => {
    const { run, findMany } = scheduledPage([
      ticket('a', 'manager'),
      ticket('b', 'other'),
    ]);
    const [own, other] = await run(Role.AGENT);
    expect(own).toMatchObject({ schedule: 'NONE' });
    expect(other).not.toHaveProperty('schedule');
    expect(findMany.mock.calls[0][0].where.OR).toEqual([
      { ticketId: 'a', userId: 'manager' },
    ]);
  });
  it.each([
    ['VIEW_ALL_APPOINTMENTS'],
    ['VIEW_ALL_SCHEDULES'],
    ['VIEW_ALL_SCHEDULES', 'VIEW_ORGANIZATION_APPOINTMENTS'],
  ])(
    'falha fechada quando falta permissão ou escopo completo %s',
    async (...keys) => {
      const { run, findMany } = scheduledPage(
        [ticket('t')],
        ['VIEW_ALL_TICKETS', ...keys],
      );
      expect((await run())[0]).not.toHaveProperty('schedule');
      expect(findMany).not.toHaveBeenCalled();
    },
  );
  it('sinaliza indisponibilidade somente aos autorizados', async () => {
    const { run, findMany } = scheduledPage([
      ticket('a', 'manager'),
      ticket('b', 'other'),
    ]);
    findMany.mockRejectedValue(new Error('agenda indisponível'));
    const [own, other] = await run(Role.AGENT);
    expect(own).toMatchObject({ schedule: null });
    expect(other).not.toHaveProperty('schedule');
  });
});
