import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { TicketPriority, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import {
  addTicketSlaHours,
  buildSlaOverrides,
  calculateSla,
  decorateWithSlaStatus,
} from './ticket-sla';

const HOUR = 3_600_000;
const createdAt = new Date('2026-01-05T12:00:00.000Z');

describe('calculateSla (#605)', () => {
  it('sem expediente nem sobrescrita usa a tabela global, em horas corridas', () => {
    const { responseDeadline, resolveDeadline } = calculateSla(
      createdAt,
      TicketPriority.HIGH,
      [],
      [],
    );
    expect(responseDeadline.getTime() - createdAt.getTime()).toBe(4 * HOUR);
    expect(resolveDeadline.getTime() - createdAt.getTime()).toBe(8 * HOUR);
  });

  it('a mesa sobrescreve só o que definiu; o resto cai no padrão', () => {
    const { responseDeadline, resolveDeadline } = calculateSla(
      createdAt,
      TicketPriority.LOW,
      [],
      [],
      { LOW: { responseHours: 2, resolveHours: null } },
    );
    expect(responseDeadline.getTime() - createdAt.getTime()).toBe(2 * HOUR);
    expect(resolveDeadline.getTime() - createdAt.getTime()).toBe(72 * HOUR);
  });

  it('a sobrescrita de solução vale sozinha, com a resposta no padrão', () => {
    const { responseDeadline, resolveDeadline } = calculateSla(
      createdAt,
      TicketPriority.LOW,
      [],
      [],
      { LOW: { responseHours: null, resolveHours: 10 } },
    );
    expect(responseDeadline.getTime() - createdAt.getTime()).toBe(24 * HOUR);
    expect(resolveDeadline.getTime() - createdAt.getTime()).toBe(10 * HOUR);
  });
});

describe('buildSlaOverrides (#605)', () => {
  it('mapeia cada coluna da mesa para a prioridade certa', () => {
    expect(
      buildSlaOverrides({
        slaCriticalResponseHours: 1,
        slaCriticalResolveHours: 2,
        slaHighResponseHours: 3,
        slaHighResolveHours: 4,
        slaMediumResponseHours: 5,
        slaMediumResolveHours: 6,
        slaLowResponseHours: 7,
        slaLowResolveHours: 8,
      }),
    ).toEqual({
      CRITICAL: { responseHours: 1, resolveHours: 2 },
      HIGH: { responseHours: 3, resolveHours: 4 },
      MEDIUM: { responseHours: 5, resolveHours: 6 },
      LOW: { responseHours: 7, resolveHours: 8 },
    });
  });
});

describe('decorateWithSlaStatus (#605)', () => {
  const base = {
    createdAt: new Date(Date.now() - 10 * HOUR),
    responseDeadline: new Date(Date.now() - HOUR),
    resolveDeadline: new Date(Date.now() + 100 * HOUR),
    slaAccumulatedPauseTime: 0,
    slaPausedAt: null,
  };

  it.each([TicketStatus.RESOLVED, TicketStatus.CLOSED])(
    'chamado %s não mostra selo de SLA',
    (status) => {
      const decorated = decorateWithSlaStatus({ ...base, status });
      expect(decorated.responseSlaStatus).toBeNull();
      expect(decorated.resolveSlaStatus).toBeNull();
    },
  );

  it('chamado aberto recebe o selo de cada prazo e mantém os campos', () => {
    const decorated = decorateWithSlaStatus({
      ...base,
      status: TicketStatus.OPEN,
    });
    expect(decorated.responseSlaStatus).toBe('BREACHED');
    expect(decorated.resolveSlaStatus).toBe('ON_TRACK');
    expect(decorated.createdAt).toBe(base.createdAt);
  });
});

describe('addTicketSlaHours (#605)', () => {
  const desk = {
    allowAddSlaHours: true,
    slaControlEnabled: true,
    listedGroupsOnly: false,
    agents: [],
    agentGroups: [],
  };

  function setup(ticket: unknown, deskRow: unknown = desk) {
    const result = fakeTicketOperationContext({
      ticket: {
        findUnique: jest.fn().mockResolvedValue(ticket),
        update: jest.fn().mockImplementation(async (args) => args.data),
      },
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(deskRow) },
    });
    // GH-710: findOne é o ponto de entrada; reflete o ticket.
    if (ticket) result.findOne.mockResolvedValue(ticket);
    return result;
  }

  it('chamado inexistente: 404', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, findOne } = setup(null);
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(
      addTicketSlaHours(ctx, 't1', 2, ticketOperationAdmin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('mesa inexistente: 400', async () => {
    const { ctx } = setup({ id: 't1', serviceDeskId: 'd1' }, null);
    await expect(
      addTicketSlaHours(ctx, 't1', 2, ticketOperationAdmin),
    ).rejects.toThrow('Invalid serviceDeskId: service desk does not exist');
  });

  it('mesa que não permite: recusa sem gravar', async () => {
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1' },
      { ...desk, allowAddSlaHours: false },
    );
    await expect(
      addTicketSlaHours(ctx, 't1', 2, ticketOperationAdmin),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('prazo vazio conta a partir de agora; prazo existente é estendido', async () => {
    const resolveDeadline = new Date('2030-01-01T00:00:00.000Z');
    const { ctx, prisma } = setup({
      id: 't1',
      serviceDeskId: 'd1',
      responseDeadline: null,
      resolveDeadline,
    });
    const before = Date.now();
    const data = (await addTicketSlaHours(
      ctx,
      't1',
      3,
      ticketOperationAdmin,
    )) as unknown as { responseDeadline: Date; resolveDeadline: Date };

    expect(data.resolveDeadline.getTime()).toBe(
      resolveDeadline.getTime() + 3 * HOUR,
    );
    expect(data.responseDeadline.getTime()).toBeGreaterThanOrEqual(
      before + 3 * HOUR,
    );
    expect(prisma.ticketAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'SLA_HOURS_ADDED',
        prevVal: '3',
        newVal: '3',
        ticketId: 't1',
        userId: 'admin-1',
      },
    });
  });

  it('prazo de resposta existente é estendido; o de solução vazio conta de agora', async () => {
    const responseDeadline = new Date('2030-01-01T00:00:00.000Z');
    const { ctx } = setup({
      id: 't1',
      serviceDeskId: 'd1',
      responseDeadline,
      resolveDeadline: null,
    });
    const before = Date.now();
    const data = (await addTicketSlaHours(
      ctx,
      't1',
      1,
      ticketOperationAdmin,
    )) as unknown as { responseDeadline: Date; resolveDeadline: Date };

    expect(data.responseDeadline.getTime()).toBe(
      responseDeadline.getTime() + HOUR,
    );
    expect(data.resolveDeadline.getTime()).toBeGreaterThanOrEqual(
      before + HOUR,
    );
  });

  it('SLA desligado na mesa: 400', async () => {
    const { ctx } = setup(
      { id: 't1', serviceDeskId: 'd1' },
      { ...desk, slaControlEnabled: false },
    );
    await expect(
      addTicketSlaHours(ctx, 't1', 2, ticketOperationAdmin),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
