import { BadRequestException } from '@nestjs/common';
import { TicketPriority, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  prismaKnownRequestError,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { createTicket } from './ticket-creation';

const desk = {
  id: 'd1',
  active: true,
  acceptingNewTickets: true,
  internalUse: false,
  openByAgentsOnly: false,
  catalogRequiredOnOpen: false,
  requireRequesterName: false,
  requireRequesterEmail: false,
  requireRequesterPhone: false,
  requireRequesterExtension: false,
  requireResourceGroup: false,
  requireAttachments: false,
  listedGroupsOnly: false,
  unlistedCanCreateTicket: true,
  slaControlEnabled: false,
  defaultOpenStatus: null,
  priorities: [],
  agents: [],
  agentGroups: [],
  stages: [],
};

const dto = {
  title: 'Impressora parada',
  description: '<p>sem papel</p>',
  serviceDeskId: 'd1',
  semCatalogo: true,
} as CreateTicketDto;

/** `create` roda dentro de `$transaction`: o callback recebe `tx`, que aqui é o mesmo objeto de mentira. */
function setup(create: jest.Mock, catalogItem: unknown = null) {
  const tx = {
    ticket: {
      findFirst: jest.fn().mockResolvedValue({ protocol: 'AP-2026-0007' }),
      create,
    },
  };
  const fake = fakeTicketOperationContext({
    serviceDesk: { findUnique: jest.fn().mockResolvedValue(desk) },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    serviceCatalogItem: {
      findUnique: jest.fn().mockResolvedValue(catalogItem),
    },
  });
  (fake.prisma as Record<string, unknown>).$transaction = jest.fn(
    async (callback: (client: typeof tx) => unknown) => callback(tx),
  );
  return { ...fake, tx };
}

describe('createTicket (#605)', () => {
  it('solicitante não achado: grava sem organização e com o status OPEN padrão', async () => {
    const create = jest
      .fn()
      .mockImplementation(async (args) => ({ ...args.data, requester: null }));
    const { ctx, emit } = setup(create);
    const ticket = await createTicket(ctx, dto, ticketOperationAdmin);
    const { data } = create.mock.calls[0][0];
    expect(data.protocol).toMatch(/^AP-\d{4}-0008$/);
    expect(data.commercialOrganizationId).toBeNull();
    expect(data.status).toBe(TicketStatus.OPEN);
    expect(data.stageId).toBeUndefined();
    expect(data.responseDeadline).toBeNull();
    expect(data.priority).toBe(TicketPriority.MEDIUM);
    expect(emit).toHaveBeenCalledWith('ticket.created', {
      ticket,
      requesterEmail: undefined,
    });
  });

  it('item de catálogo inativo não troca prioridade nem mesa', async () => {
    const create = jest.fn().mockImplementation(async (args) => args.data);
    const { ctx, prisma } = setup(create, {
      isActive: false,
      defaultPriority: TicketPriority.CRITICAL,
      defaultServiceDeskId: 'd-outra',
    });
    await createTicket(
      ctx,
      { ...dto, catalogItemId: 'cat-1', semCatalogo: undefined },
      ticketOperationAdmin,
    );
    expect(prisma.serviceDesk.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'd1' } }),
    );
    expect(create.mock.calls[0][0].data.priority).toBe(TicketPriority.MEDIUM);
  });

  it('item de catálogo ativo define prioridade e mesa', async () => {
    const create = jest.fn().mockImplementation(async (args) => args.data);
    const { ctx, prisma } = setup(create, {
      isActive: true,
      defaultPriority: TicketPriority.HIGH,
      defaultServiceDeskId: 'd1',
    });
    await createTicket(
      ctx,
      {
        ...dto,
        serviceDeskId: 'd-pedida',
        catalogItemId: 'cat-1',
        semCatalogo: undefined,
      },
      ticketOperationAdmin,
    );
    expect(prisma.serviceDesk.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'd1' } }),
    );
    expect(create.mock.calls[0][0].data.priority).toBe(TicketPriority.HIGH);
  });

  it('desiste depois de 3 colisões de protocolo e guarda o último erro como causa', async () => {
    const collision = prismaKnownRequestError('P2002', {
      target: ['protocol'],
    });
    const create = jest.fn().mockRejectedValue(collision);
    const { ctx } = setup(create);
    const error = await createTicket(ctx, dto, ticketOperationAdmin).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(
      'Could not generate a unique ticket protocol after multiple attempts',
    );
    expect((error as Error & { cause?: unknown }).cause).toBe(collision);
    expect(create).toHaveBeenCalledTimes(3);
  });

  it('mesa apagada entre a leitura e a gravação (chave estrangeira): 400', async () => {
    const create = jest
      .fn()
      .mockRejectedValue(prismaKnownRequestError('P2003'));
    const { ctx } = setup(create);
    await expect(createTicket(ctx, dto, ticketOperationAdmin)).rejects.toThrow(
      'Invalid serviceDeskId: service desk does not exist',
    );
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('unicidade em outra coluna não é tratada como colisão de protocolo', async () => {
    const other = prismaKnownRequestError('P2002', { target: ['csatToken'] });
    const create = jest.fn().mockRejectedValue(other);
    const { ctx } = setup(create);
    await expect(createTicket(ctx, dto, ticketOperationAdmin)).rejects.toBe(
      other,
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
});
