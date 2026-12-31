import { Role, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { findTickets } from './ticket-list-query';

const hour = (n: number) => new Date(Date.UTC(2026, 1, 3, n));
function row(id: string) {
  return {
    id,
    status: TicketStatus.OPEN,
    createdAt: hour(10),
    resolveDeadline: hour(18),
    responseDeadline: null,
    slaAccumulatedPauseTime: 0,
    slaPausedAt: null,
  };
}
function revision(from: number, to: number) {
  return { previousDeadline: hour(from), resolveDeadline: hour(to) };
}
function technical(id: string, history: ReturnType<typeof revision>[] = []) {
  return {
    id,
    resolveDeadline: hour(18),
    serviceDesk: { businessHours: [], holidays: [] },
    technicalEstimate: { startedAt: hour(14), minutes: 240, history },
  };
}
function batch(rows: ReturnType<typeof row>[], details: unknown[]) {
  const findMany = jest
    .fn()
    .mockResolvedValueOnce(rows)
    .mockResolvedValueOnce(details);
  const groupBy = jest.fn().mockResolvedValue([]);
  const { ctx } = fakeTicketOperationContext({
    worklog: { groupBy },
    ticket: { findMany, count: jest.fn().mockResolvedValue(rows.length) },
  });
  const isEnabled = jest.fn(() => true);
  const hasPermission = jest.fn(async () => true);
  const resolve = jest.fn(async () => ({ scope: 'ASSIGNED' }));
  Object.assign(ctx, {
    flags: { isEnabled, isRbacPermissionOnly: () => true },
    permissions: { hasPermission },
    scope: {
      ticketWhere: async () => ({
        serviceDesk: { agents: { some: { id: 'u' } } },
      }),
      serviceDeskWhere: async () => ({ id: 'desk' }),
    },
    deskAccess: { resolve },
  });
  async function run(role: Role = Role.AGENT, includeIndicators = 'true') {
    return (
      await findTickets(
        ctx,
        { includeIndicators },
        { ...ticketOperationAdmin, id: 'u', role },
      )
    ).data.map((t) => t.indicators?.internal);
  }
  return { run, findMany, isEnabled, hasPermission, resolve, groupBy };
}

describe('origem do prazo técnico (#1091)', () => {
  it('resume em lote a última redefinição comprovada, inclusive antecipação', async () => {
    const { run, findMany, hasPermission } = batch(
      [row('a'), row('b')],
      [
        technical('b', [revision(19, 18)]),
        technical('a', [revision(18, 18), revision(16, 18), revision(14, 16)]),
      ],
    );
    expect(await run()).toMatchObject([
      {
        deadlineChange: {
          origin: 'MANAGER',
          previousDeadline: hour(16).toISOString(),
        },
      },
      {
        deadlineChange: {
          origin: 'MANAGER',
          previousDeadline: hour(19).toISOString(),
        },
      },
    ]);
    expect(hasPermission).toHaveBeenCalledWith('u', 'CREATE_EDIT_WORKLOGS');
    expect(findMany).toHaveBeenCalledTimes(2);
    const query = findMany.mock.calls[1][0];
    expect(query.where.id.in).toEqual(['a', 'b']);
    expect(JSON.stringify(query.where)).toContain('listedGroupsOnly');
    expect(JSON.stringify(query.where)).toContain('desk');
    expect(JSON.stringify(query.select)).not.toMatch(/author|reason/);
  });
  it('separa o início automático de uma revisão, sem deduzir uma data anterior', async () => {
    const { run } = batch(
      [row('a'), row('b'), row('c')],
      [
        technical('a'),
        technical('b', [revision(13, 16)]),
        {
          ...technical('c'),
          technicalEstimate: {
            startedAt: null,
            minutes: 240,
            history: [revision(18, 18)],
          },
        },
      ],
    );
    const [automatic, stale, withoutStart] = await run();
    expect(automatic).toMatchObject({
      deadlineChange: { origin: 'TECHNICAL', previousDeadline: null },
    });
    expect(stale).not.toHaveProperty('deadlineChange');
    expect(withoutStart).not.toHaveProperty('deadlineChange');
  });
  it('não usa revisões de outros chamados e descarta resposta desatualizada', async () => {
    const { run } = batch(
      [row('a'), row('b')],
      [technical('outside'), { ...technical('b'), resolveDeadline: hour(19) }],
    );
    for (const item of await run())
      expect(item).not.toHaveProperty('deadlineChange');
  });
  it.each([Role.CLIENT, Role.CLIENT_MASTER])(
    'não inclui dados técnicos nem com escopo forçado de %s',
    async (role) => {
      const { run, findMany } = batch([row('a')], [technical('a')]);
      expect(await run(role)).toEqual([undefined]);
      expect(findMany).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['flag', 'permissão', 'mesa', 'opção'])(
    'bloqueia a consulta técnica sem %s',
    async (key) => {
      const { run, findMany, isEnabled, hasPermission, resolve } = batch(
        [row('a')],
        [technical('a')],
      );
      if (key === 'flag') isEnabled.mockReturnValue(false);
      if (key === 'permissão') hasPermission.mockResolvedValue(false);
      if (key === 'mesa') resolve.mockResolvedValue({ scope: 'ORGANIZATION' });
      const [item] = await run(Role.AGENT, key === 'opção' ? 'false' : 'true');
      expect(item ?? {}).not.toHaveProperty('deadlineChange');
      expect(findMany).toHaveBeenCalledTimes(1);
    },
  );
  it('mantém o prazo público e o SLA mesmo se a consulta de estimativas falhar', async () => {
    const { run, findMany } = batch([row('a')], []);
    findMany
      .mockReset()
      .mockResolvedValueOnce([row('a')])
      .mockRejectedValueOnce(new Error('indisponível'));
    const [item] = await run();
    expect(item).toHaveProperty('slaPercent');
    expect(item).not.toHaveProperty('deadlineChange');
    expect(findMany).toHaveBeenCalledTimes(2);
  });
});

describe('esforço técnico do resumo (#1092)', () => {
  it('inclui pendentes uma só vez e preserva saldo excedido a partir das somas do banco', async () => {
    const { run, groupBy } = batch(
      [row('a'), row('b'), row('c')],
      [
        technical('a'),
        technical('b'),
        { ...technical('c'), technicalEstimate: null },
      ],
    );
    groupBy.mockResolvedValue([
      { ticketId: 'a', approvalStatus: 'APPROVED', _sum: { minutes: 240 } },
      { ticketId: 'a', approvalStatus: 'PENDING', _sum: { minutes: 60 } },
      { ticketId: 'a', approvalStatus: 'REJECTED', _sum: { minutes: 60 } },
      { ticketId: 'b', approvalStatus: null, _sum: { minutes: 240 } },
      { ticketId: 'c', approvalStatus: null, _sum: { minutes: 30 } },
    ]);
    expect(await run()).toMatchObject([
      { effort: { minutes: 240, consumedMinutes: 300, pendingMinutes: 60 } },
      { effort: { minutes: 240, consumedMinutes: 240, pendingMinutes: 0 } },
      { effort: { minutes: null, consumedMinutes: 30, pendingMinutes: 0 } },
    ]);
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['ticketId', 'approvalStatus'],
        where: expect.objectContaining({
          voidedAt: null,
          ticketId: { in: ['a', 'b', 'c'] },
        }),
        _sum: { minutes: true },
      }),
    );
  });
  it.each([1, 20])(
    'uma agregação só para os IDs autorizados (%i chamados)',
    async (n) => {
      const rows = Array.from({ length: n }, (_, i) => row('t' + i));
      const { run, groupBy } = batch(
        [...rows, row('oculto')],
        rows.map((t) => technical(t.id)),
      );
      const result = await run();
      expect(result[0]).toMatchObject({
        effort: { minutes: 240, consumedMinutes: 0, pendingMinutes: 0 },
      });
      expect(result[n]).not.toHaveProperty('effort');
      expect(groupBy).toHaveBeenCalledTimes(1);
      expect(groupBy.mock.calls[0][0].where.ticketId.in).toEqual(
        rows.map((t) => t.id),
      );
    },
  );
  it('distingue erro de ausência de permissão e conserva o marco da revisão', async () => {
    const failure = batch([row('a')], [technical('a', [revision(14, 18)])]);
    failure.groupBy.mockRejectedValue(new Error('indisponível'));
    expect((await failure.run())[0]).toMatchObject({
      effort: null,
      deadlineChange: { origin: 'MANAGER' },
    });
    const denied = batch([row('a')], [technical('a')]);
    denied.hasPermission.mockResolvedValue(false);
    expect((await denied.run())[0]).not.toHaveProperty('effort');
    expect(denied.groupBy).not.toHaveBeenCalled();
  });
});
