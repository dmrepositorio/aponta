import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TicketPriority } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { createTicket } from './ticket-creation';

const COMPANY_A = '11111111-1111-4111-8111-111111111111';
const COMPANY_B = '22222222-2222-4222-8222-222222222222';

const openDesk = {
  id: 'd-final',
  active: true,
  acceptingNewTickets: true,
  slaControlEnabled: false,
  allowCrossDeskInteraction: false,
  unlistedCanCreateTicket: true,
  priorities: [],
  agents: [],
  agentGroups: [],
  stages: [],
};

const dto = {
  title: 'Relatório de vendas',
  description: '<p>novo campo</p>',
  serviceDeskId: 'd-tela',
  semCatalogo: true,
  commercialOrganizationId: COMPANY_A,
} as CreateTicketDto;

function setup({
  canChoose = true,
  linked = [{ id: COMPANY_A }] as { id: string }[],
  catalogItem = null as unknown,
  scope = 'ALL',
} = {}) {
  const create = jest.fn(async (args) => args.data);
  const queryRaw = jest.fn().mockResolvedValue(linked);
  const fake = fakeTicketOperationContext({
    serviceDesk: { findUnique: jest.fn().mockResolvedValue(openDesk) },
    user: {
      findUnique: jest.fn().mockResolvedValue({ organizationId: COMPANY_B }),
    },
    serviceCatalogItem: {
      findUnique: jest.fn().mockResolvedValue(catalogItem),
    },
    ticket: { findFirst: jest.fn().mockResolvedValue(null), create },
  });
  (fake.prisma as Record<string, unknown>).$queryRaw = queryRaw;
  fake.ctx.commercialAccess = { canChoose: async () => canChoose } as never;
  fake.ctx.deskAccess = {
    resolve: async () => ({ canUseInternalDesks: true, scope }),
  } as never;
  return { ...fake, create, queryRaw };
}

const open = (
  { ctx }: ReturnType<typeof setup>,
  input: CreateTicketDto = dto,
) => createTicket(ctx, input, ticketOperationAdmin);

describe('empresa comercial escolhida na abertura (#1051)', () => {
  it('grava a empresa escolhida e mantém quem abriu como solicitante', async () => {
    const scenario = setup();
    await open(scenario);
    expect(scenario.create.mock.calls[0][0].data).toMatchObject({
      commercialOrganizationId: COMPANY_A,
      requesterId: ticketOperationAdmin.id,
    });
  });

  it('sem escolha, vale a organização do solicitante, sem consultar vínculo', async () => {
    const scenario = setup({ canChoose: false });
    const { commercialOrganizationId: _omitted, ...withoutChoice } = dto;
    await open(scenario, withoutChoice as CreateTicketDto);
    expect(scenario.create.mock.calls[0][0].data.commercialOrganizationId).toBe(
      COMPANY_B,
    );
    expect(scenario.queryRaw).not.toHaveBeenCalled();
  });

  it('403 sem autorização, antes de qualquer consulta', async () => {
    const scenario = setup({ canChoose: false });
    await expect(open(scenario)).rejects.toMatchObject({ status: 403 });
    expect(scenario.queryRaw).not.toHaveBeenCalled();
    expect(scenario.prisma.serviceDesk.findUnique).not.toHaveBeenCalled();
    expect(scenario.emit).not.toHaveBeenCalled();
  });

  it('403 em mesa fora do alcance do atendente', async () => {
    const scenario = setup({ scope: 'ASSIGNED' });
    await expect(open(scenario)).rejects.toMatchObject({ status: 403 });
    expect(scenario.create).not.toHaveBeenCalled();
  });

  it('400 genérico sem vínculo válido, sem chamado nem evento', async () => {
    const scenario = setup({ linked: [] });
    await expect(open(scenario)).rejects.toMatchObject({
      status: 400,
      message:
        'Este cliente não pode ser a empresa comercial de um chamado nesta mesa',
    });
    expect(scenario.create).not.toHaveBeenCalled();
    expect(scenario.emit).not.toHaveBeenCalled();
  });

  it('confere o vínculo com a mesa do catálogo, não com a da tela', async () => {
    const scenario = setup({
      catalogItem: {
        isActive: true,
        defaultPriority: TicketPriority.LOW,
        defaultServiceDeskId: 'd-final',
      },
    });
    await open(scenario, {
      ...dto,
      semCatalogo: undefined,
      catalogItemId: 'item-1',
    });
    expect(scenario.queryRaw.mock.calls[0][0].values).toEqual([
      COMPANY_A,
      'd-final',
    ]);
  });

  it.each([
    ['nulo', null, false],
    ['vazio', '', false],
    ['fora do formato', 'empresa-a', false],
    ['UUID', COMPANY_A, true],
    ['omitido', undefined, true],
  ])('DTO com valor %s', async (_case, commercialOrganizationId, valid) => {
    const errors = await validate(
      plainToInstance(CreateTicketDto, {
        title: 't',
        description: 'd',
        serviceDeskId: COMPANY_B,
        commercialOrganizationId,
      }),
    );
    expect(errors.length === 0).toBe(valid);
  });
});
