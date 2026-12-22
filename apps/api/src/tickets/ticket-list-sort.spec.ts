import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { TICKET_SORT_FIELDS, TicketQueryDto } from './dto/ticket-query.dto';
import { findTickets } from './ticket-list-query';

async function captureListQuery(query: TicketQueryDto) {
  const { ctx, prisma } = fakeTicketOperationContext({
    ticket: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  });
  await findTickets(ctx, query, ticketOperationAdmin);
  return prisma.ticket.findMany.mock.calls[0][0];
}

describe('ordenação remota da lista de chamados', () => {
  it.each([
    ['organizationName', { requester: { organization: { name: 'asc' } } }],
    ['source', { source: 'asc' }],
    ['stageName', { stage: { name: 'asc' } }],
    ['serviceDeskName', { serviceDesk: { name: 'asc' } }],
    ['resourceGroup', { resourceGroup: 'asc' }],
    ['agentName', { agent: { name: 'asc' } }],
    ['requesterName', { requester: { name: 'asc' } }],
    ['requesterEmail', { requester: { email: 'asc' } }],
  ] as const)(
    'ordena por %s e desempata antes de paginar',
    async (sortBy, field) => {
      const query = await captureListQuery({
        sortBy,
        sortDir: 'asc',
        page: '2',
        limit: '10',
      });
      expect(query.orderBy).toEqual([field, { id: 'asc' }]);
      expect(query).toMatchObject({ skip: 10, take: 10 });
      expect(TICKET_SORT_FIELDS).toContain(sortBy);
    },
  );

  it('ordena candidatos vencidos antes do recorte da página', async () => {
    const query = await captureListQuery({
      sortBy: 'agentName',
      sortDir: 'desc',
      overdue: 'true',
    });
    expect(query.orderBy).toEqual([{ agent: { name: 'desc' } }, { id: 'asc' }]);
    expect(query.take).toBeUndefined();
  });

  it('preserva a ordenação por identificador do agente', async () => {
    const query = await captureListQuery({ sortBy: 'agentId' });
    expect(query.orderBy).toEqual({ agentId: 'desc' });
  });

  it.each(['requesterPhone', 'requesterExtension', 'sla', 'constructor'])(
    'rejeita %s e mantém a ordem padrão',
    async (sortBy) => {
      const query = await captureListQuery({ sortBy, sortDir: 'asc' });
      expect(query.orderBy).toEqual({ createdAt: 'desc' });
    },
  );
});
