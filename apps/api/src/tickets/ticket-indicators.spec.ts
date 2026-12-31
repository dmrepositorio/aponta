import { Role, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { findTickets } from './ticket-list-query';

const openTicket = {
  id: 't1',
  status: TicketStatus.OPEN,
  createdAt: new Date('2026-01-02T10:00:00Z'),
  responseDeadline: new Date('2026-01-02T11:00:00Z'),
  resolveDeadline: new Date('2026-01-02T15:00:00Z'),
  slaPausedAt: null,
  slaAccumulatedPauseTime: 0,
};
function page(rows: unknown[]) {
  const fake = fakeTicketOperationContext({
    ticket: {
      findMany: jest.fn().mockResolvedValue(rows),
      count: jest.fn().mockResolvedValue(rows.length),
    },
  });
  return {
    ctx: fake.ctx,
    run: async (role: Role = Role.AGENT) =>
      (
        await findTickets(
          fake.ctx,
          { includeIndicators: 'true' },
          { ...ticketOperationAdmin, role },
        )
      ).data,
  };
}
describe('SLA no resumo da equipe (#1090)', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-02T14:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it.each([Role.AGENT, Role.AGENT_MASTER, Role.ADMIN])(
    'usa o mesmo relógio de risco para %s',
    async (role) => {
      const { run } = page([openTicket]);
      const [row] = await run(role);
      expect(row).toMatchObject({
        resolveSlaStatus: 'AT_RISK',
        indicators: {
          effectiveResolveDeadline: '2026-01-02T15:00:00.000Z',
          internal: {
            asOf: '2026-01-02T14:00:00.000Z',
            effectiveResponseDeadline: '2026-01-02T11:00:00.000Z',
            slaPercent: 80,
            remainingMinutes: 60,
          },
        },
      });
    },
  );
  it('congela a fração em pausa e desloca os prazos uma vez', async () => {
    const { run } = page([
      {
        ...openTicket,
        slaPausedAt: new Date('2026-01-02T13:30:00Z'),
        slaAccumulatedPauseTime: 30,
      },
    ]);
    for (const time of ['14', '15']) {
      jest.setSystemTime(new Date('2026-01-02T' + time + ':00:00Z'));
      const [row] = await run();
      expect(row).toMatchObject({
        resolveSlaStatus: 'ON_TRACK',
        indicators: {
          internal: {
            slaPercent: 60,
            remainingMinutes: 120,
            effectiveResponseDeadline:
              '2026-01-02T' + (Number(time) - 2) + ':00:00.000Z',
          },
        },
      });
    }
  });
  it('limita a barra no vencimento e indica atraso sem saldo negativo de progresso', async () => {
    const { run } = page([openTicket]);
    for (const minutes of [0, 15]) {
      jest.setSystemTime(
        new Date(Date.parse('2026-01-02T15:00:00Z') + minutes * 60000),
      );
      expect((await run())[0]).toMatchObject({
        resolveSlaStatus: 'BREACHED',
        indicators: {
          internal: {
            slaPercent: 100,
            remainingMinutes: minutes === 0 ? 0 : -minutes,
          },
        },
      });
    }
  });
  it('omite a barra sem intervalo válido e o bloco interno em encerrados', async () => {
    const { run } = page([
      { ...openTicket, resolveDeadline: null },
      { ...openTicket, resolveDeadline: openTicket.createdAt },
      { ...openTicket, status: TicketStatus.RESOLVED },
      { ...openTicket, status: TicketStatus.CLOSED },
    ]);
    const [missing, invalid, resolved, closed] = await run();
    expect(missing.indicators).toMatchObject({
      internal: { slaPercent: null, remainingMinutes: null },
    });
    expect(invalid.indicators).toMatchObject({
      internal: { slaPercent: null },
    });
    for (const row of [resolved, closed])
      expect(row.indicators).toEqual({
        effectiveResolveDeadline: '2026-01-02T15:00:00.000Z',
      });
  });
  it('não concede dados da equipe a quem só enxerga os próprios chamados', async () => {
    const { ctx, run } = page([openTicket]);
    Object.assign(ctx, {
      scope: { ticketWhere: async () => ({ requesterId: 'admin-1' }) },
    });
    expect((await run())[0].indicators).toEqual({
      effectiveResolveDeadline: '2026-01-02T15:00:00.000Z',
    });
  });
});
