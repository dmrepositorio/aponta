import { validateSync } from 'class-validator';
import { Role, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { TicketQueryDto } from './dto/ticket-query.dto';
import { CLOSED_STATUSES, findTickets } from './ticket-list-query';

const NOT_CLOSED = { notIn: CLOSED_STATUSES };

/** ADMIN sem ScopeAccess: o escopo do TenantHelper é `{}`, então o `where` mostra só os filtros. */
function setup(rows: unknown[] = []) {
  const fake = fakeTicketOperationContext({
    ticket: {
      findMany: jest.fn().mockResolvedValue(rows),
      count: jest.fn().mockResolvedValue(rows.length),
    },
  });
  const run = (query: Partial<TicketQueryDto>) =>
    findTickets(fake.ctx, query as TicketQueryDto, ticketOperationAdmin);
  const whereOf = () => fake.prisma.ticket.findMany.mock.calls[0][0].where;
  return { ...fake, run, whereOf };
}

describe('findTickets: filtros (#605)', () => {
  it('"não fechados" só vale quando não há status explícito', async () => {
    const plain = setup();
    await plain.run({ notClosed: 'true' });
    expect(plain.whereOf().status).toEqual(NOT_CLOSED);

    const explicit = setup();
    await explicit.run({ notClosed: 'true', status: TicketStatus.CLOSED });
    expect(explicit.whereOf().status).toBe(TicketStatus.CLOSED);
  });

  it('período só com início ou só com fim, no campo de data pedido', async () => {
    const from = setup();
    await from.run({ dateFrom: '2026-01-01' });
    expect(from.whereOf().createdAt).toEqual({ gte: new Date('2026-01-01') });

    const to = setup();
    await to.run({
      dateTo: '2026-02-01',
      dateField: 'closedAt',
    } as Partial<TicketQueryDto>);
    expect(to.whereOf().closedAt).toEqual({ lte: new Date('2026-02-01') });
    expect(to.whereOf().createdAt).toBeUndefined();
  });

  it('"não atendidos" com status explícito mantém o status pedido', async () => {
    const { run, whereOf } = setup();
    await run({ unassigned: 'true', status: TicketStatus.RESOLVED });
    expect(whereOf().agentId).toBeNull();
    expect(whereOf().status).toBe(TicketStatus.RESOLVED);
  });

  it('"fechados" não sobrescreve status explícito', async () => {
    const { run, whereOf } = setup();
    await run({ closedOnly: 'true', status: TicketStatus.OPEN });
    expect(whereOf().status).toBe(TicketStatus.OPEN);
  });

  it('lista de responsáveis vence o responsável único', async () => {
    const { run, whereOf } = setup();
    await run({ agentId: 'a1', agentIds: ['a2', 'a3'] });
    expect(whereOf().agentId).toEqual({ in: ['a2', 'a3'] });
  });
});

describe('findTickets: paginação e ordenação (#605)', () => {
  it('página e limite inválidos caem no padrão; limite tem teto de 100', async () => {
    const invalid = setup();
    const result = await invalid.run({ page: 'abc', limit: '0' });
    expect(invalid.prisma.ticket.findMany.mock.calls[0][0]).toMatchObject({
      skip: 0,
      take: 20,
    });
    expect(result.meta).toEqual({
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 1,
    });

    const huge = setup();
    await huge.run({ page: '3', limit: '500' });
    expect(huge.prisma.ticket.findMany.mock.calls[0][0]).toMatchObject({
      skip: 200,
      take: 100,
    });
  });

  it('ordenação fora da lista permitida volta para createdAt desc', async () => {
    const { run, prisma } = setup();
    await run({
      sortBy: 'description',
      sortDir: 'asc',
    } as Partial<TicketQueryDto>);
    expect(prisma.ticket.findMany.mock.calls[0][0].orderBy).toEqual({
      createdAt: 'desc',
    });
  });
});

describe('findTickets: vencidos (#605)', () => {
  const hour = 3_600_000;
  const ticket = (id: string, resolveDeadline: Date) => ({
    id,
    status: TicketStatus.OPEN,
    createdAt: new Date(Date.now() - 50 * hour),
    responseDeadline: null,
    resolveDeadline,
    slaAccumulatedPauseTime: 0,
    slaPausedAt: null,
  });

  it('com status explícito não força "não fechados" e pagina em memória', async () => {
    const late = (id: string) => ticket(id, new Date(Date.now() - hour));
    const { run, prisma, whereOf } = setup([
      late('v1'),
      ticket('ok', new Date(Date.now() + 100 * hour)),
      late('v2'),
      late('v3'),
    ]);
    const result = await run({
      overdue: 'true',
      status: TicketStatus.IN_PROGRESS,
      page: '2',
      limit: '2',
    });
    expect(whereOf().status).toBe(TicketStatus.IN_PROGRESS);
    expect(prisma.ticket.count).not.toHaveBeenCalled();
    expect(result.data.map((t) => t.id)).toEqual(['v3']);
    expect(result.meta).toEqual({ total: 3, page: 2, limit: 2, totalPages: 2 });
  });
});

describe('resumo autorizado da página (#1088)', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-02T17:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const ticket = {
    id: 't1',
    createdAt: new Date('2026-01-02T12:00:00Z'),
    resolveDeadline: new Date('2026-01-02T16:00:00Z'),
    responseDeadline: null,
    slaAccumulatedPauseTime: 30,
    slaPausedAt: null,
    status: TicketStatus.OPEN,
  };
  const requested = Object.assign(new TicketQueryDto(), {
    includeIndicators: 'true',
  });

  it.each([Role.CLIENT, Role.CLIENT_MASTER])(
    'envia somente prazo efetivo para %s',
    async (role) => {
      const { ctx } = setup([
        ticket,
        { ...ticket, id: 't2', resolveDeadline: null },
      ]);
      const result = await findTickets(ctx, requested, {
        ...ticketOperationAdmin,
        role,
        organizationId: 'org1',
      });
      expect(result.data).toMatchObject([
        {
          indicators: { effectiveResolveDeadline: '2026-01-02T16:30:00.000Z' },
        },
        { indicators: { effectiveResolveDeadline: null } },
      ]);
      expect(Object.keys(Reflect.get(result.data[0], 'indicators'))).toEqual([
        'effectiveResolveDeadline',
      ]);
    },
  );

  it('inclui pausa em curso apenas uma vez e preserva a página de vencidos', async () => {
    const { run } = setup([
      ticket,
      { ...ticket, id: 't2', slaPausedAt: new Date('2026-01-02T16:50:00Z') },
    ]);
    const result = await run({
      ...requested,
      overdue: 'true',
      page: '2',
      limit: '1',
    });
    expect(result.meta.total).toBe(2);
    expect(result.data).toMatchObject([
      {
        id: 't2',
        indicators: { effectiveResolveDeadline: '2026-01-02T16:40:00.000Z' },
      },
    ]);
  });

  it('preserva o contrato sem a opção e rejeita valores inválidos', async () => {
    const { run } = setup([ticket]);
    expect((await run({})).data[0]).not.toHaveProperty('indicators');
    expect(
      (await run({ ...requested, includeIndicators: 'false' })).data[0],
    ).not.toHaveProperty('indicators');
    const invalid = Object.assign(new TicketQueryDto(), {
      includeIndicators: 'yes',
    });
    expect(validateSync(invalid).map((e) => e.property)).toContain(
      'includeIndicators',
    );
  });
});
