import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { TicketPriority, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  prismaKnownRequestError,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { PermissionsService } from '../permissions/permissions.service';
import { CommercialCreationAccess } from './commercial-creation-access';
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
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'link' }]),
    serviceDesk: { findUnique: jest.fn().mockResolvedValue(desk) },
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

describe('Empresa comercial na mesa efetiva (#1055)', () => {
  const selection = {
    ...dto,
    commercialOrganizationId: '123e4567-e89b-12d3-a456-426614174002',
  };
  function commercialSetup(catalogItem: unknown = null) {
    const fake = setup(
      jest.fn().mockImplementation(async (args) => args.data),
      catalogItem,
    );
    fake.ctx.commercialAccess = new CommercialCreationAccess(
      new FeatureFlagsService(FEATURE_FLAGS, {
        FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE: 'true',
      }),
      {} as PermissionsService,
    );
    return fake;
  }

  it('preserva o administrador sem empresa como solicitante e salva a escolha', async () => {
    const { ctx } = commercialSetup();
    const ticket = await createTicket(ctx, selection, ticketOperationAdmin);
    expect(ticket).toMatchObject({
      requesterId: ticketOperationAdmin.id,
      commercialOrganizationId: selection.commercialOrganizationId,
    });
  });

  it('revalida a mesa do catálogo e não a mesa enviada no formulário', async () => {
    const { ctx, tx } = commercialSetup({
      isActive: true,
      defaultPriority: TicketPriority.HIGH,
      defaultServiceDeskId: 'desk-final',
    });
    const ticket = await createTicket(
      ctx,
      { ...selection, catalogItemId: 'item', semCatalogo: undefined },
      ticketOperationAdmin,
    );
    expect(tx.serviceDesk.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'desk-final' } }),
    );
    expect(ticket.serviceDeskId).toBe('desk-final');
  });

  it('recusa antes de consultar o cliente quando a atribuição está indisponível', async () => {
    const { ctx, tx, emit } = setup(
      jest.fn().mockImplementation(async (args) => args.data),
    );
    await expect(
      createTicket(ctx, selection, ticketOperationAdmin),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.ticket.create).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it.each(['cliente inativo', 'mesa removida', 'vínculo ausente'])(
    'rejeita %s sem gravar ou notificar',
    async (reason) => {
      const { ctx, tx, emit } = commercialSetup();
      const missing = [
        'cliente inativo',
        'mesa removida',
        'vínculo ausente',
      ].indexOf(reason);
      for (let i = 0; i < missing; i++)
        tx.$queryRaw.mockResolvedValueOnce([{ id: 'exists' }]);
      tx.$queryRaw.mockResolvedValueOnce([]);
      await expect(
        createTicket(ctx, selection, ticketOperationAdmin),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(tx.ticket.create).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalled();
    },
  );

  it('não grava se o item mudou de mesa ou foi desativado', async () => {
    const { ctx, tx, emit } = commercialSetup({
      isActive: true,
      defaultPriority: TicketPriority.HIGH,
      defaultServiceDeskId: 'desk-final',
    });
    tx.$queryRaw.mockImplementation(async (query) =>
      query.sql.includes('ServiceCatalogItem') ? [] : [{ id: 'exists' }],
    );
    await expect(
      createTicket(
        ctx,
        { ...selection, catalogItemId: 'item', semCatalogo: undefined },
        ticketOperationAdmin,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.ticket.create).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('rejeita mesa desativada na transação', async () => {
    const { ctx, tx, emit } = commercialSetup();
    tx.serviceDesk.findUnique.mockResolvedValue({ ...desk, active: false });
    await expect(
      createTicket(ctx, selection, ticketOperationAdmin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.ticket.create).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });
});
