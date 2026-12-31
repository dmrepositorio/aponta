import { Role, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { findTickets } from './ticket-list-query';
import { DEFAULT_GROUP_KEY } from '../permission-groups/default-permission-groups';

const at = (h: number) => new Date(Date.UTC(2026, 1, 1, h));
function ticket(id: string, status: TicketStatus = TicketStatus.OPEN) {
  return {
    id,
    agentId: id === 'assign' ? null : 'consultor',
    status,
    createdAt: at(8),
    responseDeadline: null,
    resolveDeadline: [
      'exhausted',
      'reply',
      'approval',
      'assign',
      'late',
    ].includes(id)
      ? at(11)
      : at(15),
    slaAccumulatedPauseTime: 0,
    slaPausedAt: null,
  };
}
function setup(permissionOnly = false) {
  const rows = [
    ticket('assign', TicketStatus.PENDING_APPROVAL),
    ticket('approval', TicketStatus.PENDING_APPROVAL),
    ticket('reply', TicketStatus.PENDING_CUSTOMER),
    ticket('exhausted'),
    ticket('late'),
    ticket('estimate'),
    ticket('schedule'),
    ticket('ended'),
    ticket('track'),
    ticket('closed', TicketStatus.CLOSED),
  ];
  const findFirst = jest.fn().mockResolvedValue(null);
  const findMany = jest
    .fn()
    .mockResolvedValueOnce(rows)
    .mockResolvedValueOnce(
      rows.map(({ id, resolveDeadline }) => ({
        id,
        resolveDeadline,
        technicalEstimate:
          id === 'estimate'
            ? null
            : { minutes: 120, startedAt: null, history: [] },
      })),
    );
  const visits = jest.fn().mockResolvedValue([
    {
      ticketId: 'ended',
      userId: 'consultor',
      startTime: at(9),
      endTime: at(11),
    },
    {
      ticketId: 'track',
      userId: 'consultor',
      startTime: at(11),
      endTime: at(13),
    },
  ]);
  const { ctx } = fakeTicketOperationContext({
    ticket: { findMany, count: jest.fn().mockResolvedValue(rows.length) },
    user: { findFirst },
    appointment: { findMany: visits },
    worklog: {
      groupBy: jest
        .fn()
        .mockResolvedValue([
          {
            ticketId: 'exhausted',
            approvalStatus: null,
            _sum: { minutes: 120 },
          },
        ]),
    },
  });
  const hasPermission = jest.fn(
    async (_id: string, _permission: string) => true,
  );
  Object.assign(ctx, {
    flags: {
      isEnabled: () => true,
      isRbacPermissionOnly: () => permissionOnly,
    },
    scope: {
      ticketWhere: async () => ({}),
      serviceDeskWhere: async () => ({}),
      appointmentWhere: async () => ({}),
    },
    deskAccess: { resolve: async () => ({ scope: 'ALL' }) },
    agendaAccess: { canViewOtherUsers: async () => true },
    permissions: { hasPermission },
  });
  async function run(
    role: Role = Role.AGENT_MASTER,
    includeIndicators = 'true',
  ) {
    const result = await findTickets(
      ctx,
      { includeIndicators },
      { ...ticketOperationAdmin, role },
    );
    return result.data.map((t) => t.indicators?.internal);
  }
  return { run, findFirst, visits, hasPermission };
}
describe('próximo passo exclusivo do gestor (#1094)', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(at(12));
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('respeita a precedência e não sugere ações após o encerramento', async () => {
    const { run } = setup();
    const results = await run();
    expect(results.slice(0, -1)).toMatchObject(
      [
        'Atribuir responsável',
        'Analisar aprovação',
        'Acompanhar resposta',
        'Revisar estimativa',
        'Alinhar novo prazo',
        'Solicitar estimativa',
        'Agendar atendimento',
        'Agendar atendimento',
        'Acompanhar execução',
      ].map((nextStep) => ({ nextStep })),
    );
    expect(results.at(-1)).toBeUndefined();
  });
  it.each([Role.AGENT, Role.ADMIN, Role.CLIENT, Role.CLIENT_MASTER])(
    'não sugere ações para %s',
    async (role) => {
      const { run } = setup();
      for (const summary of await run(role))
        expect(summary ?? {}).not.toHaveProperty('nextStep');
    },
  );
  it('em modo de permissões confirma uma só vez o grupo gerencial efetivo', async () => {
    const { run, findFirst } = setup(true);
    findFirst.mockResolvedValue({ id: 'admin-1' });
    expect((await run())[0]).toMatchObject({
      nextStep: 'Atribuir responsável',
    });
    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(findFirst.mock.calls[0][0].where)).toContain(
      DEFAULT_GROUP_KEY[Role.AGENT_MASTER],
    );
  });
  it('não basta ser AGENT_MASTER quando a conta não tem o grupo efetivo', async () => {
    const { run } = setup(true);
    for (const summary of await run())
      expect(summary ?? {}).not.toHaveProperty('nextStep');
  });
  it('não recomenda agendar ou revisar estimativa com base em dados negados', async () => {
    const { run, hasPermission } = setup();
    hasPermission.mockResolvedValue(false);
    const summaries = await run();
    expect(summaries[3]).toMatchObject({ nextStep: 'Alinhar novo prazo' });
    expect(summaries[5]).toMatchObject({ nextStep: 'Acompanhar execução' });
  });
  it('não recomenda agendar após falha da agenda e não descarta o prazo por erro de perfil', async () => {
    const failedSchedule = setup();
    failedSchedule.visits.mockRejectedValue(new Error('indisponível'));
    expect((await failedSchedule.run())[6]).toMatchObject({
      nextStep: 'Acompanhar execução',
    });
    const failedManager = setup(true);
    failedManager.findFirst.mockRejectedValue(new Error('indisponível'));
    const summary = (await failedManager.run())[1];
    expect(summary).toHaveProperty('slaPercent');
    expect(summary).not.toHaveProperty('nextStep');
  });
});
