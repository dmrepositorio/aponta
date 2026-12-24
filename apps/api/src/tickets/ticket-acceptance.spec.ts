import { DeskAccess } from '../service-desks/desk-access';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { TicketAcceptanceService } from './ticket-acceptance.service';

const client = { id: 'customer', role: 'CLIENT' } as const;
const staff = { id: 'tech', role: 'AGENT' } as const;
const remote = {
  requesterId: client.id,
  mode: 'REMOTE',
  summary: ' Rede testada ',
};
const signed = {
  ...remote,
  mode: 'IN_PERSON',
  signerName: ' Ana ',
  confirmed: true,
  strokes: [
    [
      [0, 0],
      [5, 8],
      [600, 220],
    ],
  ],
};
const ticket = {
  serviceDesk: { listedGroupsOnly: false, agents: [], agentGroups: [] },
  requesterId: client.id,
  requester: { name: 'Ana', role: client.role, active: true },
};
const scoped = { agentId: 'tech' };

function setup() {
  const db = {
    ticket: { findFirst: jest.fn().mockResolvedValue(ticket) },
    ticketAcceptance: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'r1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ id: 't' }]),
    $transaction: jest.fn().mockImplementation((run) => run(db)),
  };
  const flags = {
    isEnabled: jest.fn().mockReturnValue(true),
    isRbacPermissionOnly: () => false,
  };
  const permissions = {
    getEffectivePermissions: async () =>
      new Set(['VIEW_ASSIGNED_SERVICE_DESKS']),
    hasPermission: jest.fn().mockResolvedValue(true),
  };
  const scope = { ticketWhere: jest.fn().mockResolvedValue(scoped) };
  const service = new TicketAcceptanceService(
    db as never,
    flags as never,
    permissions as never,
    scope as never,
    new DeskAccess(flags as never, permissions as never),
  );
  return { service, db, flags, permissions };
}

it('registra a flag e permite desativar sem consultar ou modificar o chamado', async () => {
  expect(FEATURE_FLAGS).toContainEqual(
    expect.objectContaining({
      key: 'aceite-atendimento',
      owner: 'alfredo',
      defaultValue: true,
      removeBy: '2027-03-31',
    }),
  );
  const { service, flags, db } = setup();
  flags.isEnabled.mockReturnValue(false);
  await expect(service.read('t', staff)).rejects.toThrow(NotFoundException);
  expect(db.ticket.findFirst).not.toHaveBeenCalled();
});

it('exige permissão de edição e recusa criação e cancelamento pelo cliente', async () => {
  const { service, permissions, db } = setup();
  permissions.hasPermission.mockResolvedValue(false);
  await expect(service.read('t', staff)).rejects.toThrow(ForbiddenException);
  expect(permissions.hasPermission).toHaveBeenCalledWith(
    'tech',
    'EDIT_TICKETS',
  );
  await expect(service.create('t', remote, client)).rejects.toThrow(
    ForbiddenException,
  );
  await expect(service.cancel('t', 'r1', {}, client)).rejects.toThrow(
    ForbiddenException,
  );
  expect(db.ticketAcceptance.create).not.toHaveBeenCalled();
});

it('exige escopo do chamado e seção E_SIGNATURE explicitamente habilitada', async () => {
  const { service, db } = setup();
  db.ticket.findFirst.mockResolvedValue(null);
  await expect(service.create('t', remote, staff)).rejects.toThrow(
    NotFoundException,
  );
  expect(db.ticket.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        id: 't',
        AND: [scoped],
        serviceDesk: {
          ticketSections: { some: { key: 'E_SIGNATURE', enabled: true } },
        },
      }),
    }),
  );
  expect(db.ticketAcceptance.create).not.toHaveBeenCalled();
});

it('não fornece o pedido a outro usuário da organização', async () => {
  const { service } = setup();
  const other = { role: 'CLIENT_MASTER', id: 'other' } as const;
  await expect(service.read('t', other)).rejects.toThrow(ForbiddenException);
  await expect(
    service.confirm('t', 'r1', { confirmed: true }, other),
  ).rejects.toThrow(ForbiddenException);
});

it('limita o GET ao pedido do solicitante e não seleciona traços nem dados do técnico', async () => {
  const { service, db } = setup();
  await expect(service.read('t', client)).resolves.toEqual({
    acceptance: null,
    requesterName: 'Ana',
    canManage: false,
    canRequestRemote: false,
  });
  const query = db.ticketAcceptance.findFirst.mock.calls[0][0];
  expect(query.where).toMatchObject({
    ticketId: 't',
    requesterId: client.id,
    mode: 'REMOTE',
    status: { not: 'CANCELLED' },
  });
  expect(query.select.strokes).toBeFalsy();
  expect(query.select.requestedByName).toBeFalsy();
  expect(db.ticketAcceptance.updateMany).not.toHaveBeenCalled();
});

it('separa o nome declarado, traço e técnico da confirmação presencial', async () => {
  const { service, db } = setup();
  await service.create('t', signed, staff);
  expect(db.ticketAcceptance.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        ticketId: 't',
        requesterId: client.id,
        requestedById: staff.id,
        mode: 'IN_PERSON',
        status: 'CONFIRMED',
        summary: 'Rede testada',
        signerName: 'Ana',
        strokes: signed.strokes,
        confirmedAt: expect.any(Date),
        version: 1,
      }),
    }),
  );
});

it.each([
  { confirmed: false },
  { confirmed: 'true' },
  { signerName: ' ' },
  { signerName: 'A' },
  { signerName: 'X'.repeat(121) },
  { summary: ' ' },
  { summary: 'a'.repeat(2001) },
  { strokes: [] },
  {
    strokes: [
      [
        [2, 2],
        [3, 1],
        [2, 2],
      ],
    ],
  },
  {
    strokes: [
      [
        [0, 0],
        [1, 1],
        [601, 2],
      ],
    ],
  },
  {
    strokes: [
      [
        [0, 0],
        [1, 1],
        [2, 221],
      ],
    ],
  },
  {
    strokes: [
      [
        [0, 0],
        [1, 1],
        [1.5, 3],
      ],
    ],
  },
  {
    strokes: [
      [
        [0, 0],
        [1, 1],
        [2, 3, 4],
      ],
    ],
  },
  { strokes: Array(51).fill(signed.strokes[0]) },
  { strokes: [Array.from({ length: 2001 }, (_, i) => [i % 600, 0])] },
  { mode: 'REMOTE' },
  { requestedById: 'other' },
])(
  'rejeita assinatura ou campos inválidos antes de gravar %#',
  async (change) => {
    const { service, db } = setup();
    await expect(
      service.create('t', { ...signed, ...change }, staff),
    ).rejects.toThrow(BadRequestException);
    expect(db.ticketAcceptance.create).not.toHaveBeenCalled();
  },
);

it('rejeita destinatário obsoleto e solicitante sem acesso ao portal', async () => {
  const { service, db } = setup();
  await expect(
    service.create('t', { ...remote, requesterId: 'old' }, staff),
  ).rejects.toThrow(ConflictException);
  db.ticket.findFirst.mockResolvedValue({
    ...ticket,
    requester: { ...ticket.requester, active: false },
  });
  await expect(service.create('t', remote, staff)).rejects.toThrow(
    ConflictException,
  );
});

it('registra pedido remoto pendente e mapeia disputa por um único aceite para conflito', async () => {
  const { service, db } = setup();
  await service.create('t', remote, staff);
  expect(db.ticketAcceptance.create.mock.calls[0][0].data).toMatchObject({
    mode: 'REMOTE',
    status: 'PENDING',
    requestedById: 'tech',
    requesterId: client.id,
  });
  db.ticketAcceptance.create.mockRejectedValue({ code: 'P2002' });
  await expect(service.create('t', remote, staff)).rejects.toThrow(
    ConflictException,
  );
});

it('exige cliente autenticado e confirmação explícita sem alteração do resumo', async () => {
  const { service, db } = setup();
  await expect(
    service.confirm('t', 'r1', { confirmed: true }, staff),
  ).rejects.toThrow(ForbiddenException);
  for (const body of [
    {},
    { confirmed: 1 },
    { confirmed: true, summary: 'outro' },
  ]) {
    await expect(service.confirm('t', 'r1', body, client)).rejects.toThrow(
      BadRequestException,
    );
  }
  expect(db.ticketAcceptance.updateMany).not.toHaveBeenCalled();
});

it.each(['CLIENT', 'CLIENT_MASTER'] as const)(
  'confirma uma vez, somente pedido pendente do solicitante original %s',
  async (role) => {
    const { service, db } = setup();
    await service.confirm('t', 'r1', { confirmed: true }, { ...client, role });
    const update = db.ticketAcceptance.updateMany.mock.calls[0][0];
    expect(update.where).toMatchObject({
      ticketId: 't',
      id: 'r1',
      requesterId: client.id,
      status: 'PENDING',
      mode: 'REMOTE',
    });
    expect(update.data).toMatchObject({
      confirmedById: client.id,
      signerName: 'Ana',
      confirmedAt: expect.any(Date),
      status: 'CONFIRMED',
    });
    db.ticketAcceptance.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.confirm('t', 'r1', { confirmed: true }, client),
    ).rejects.toThrow(ConflictException);
  },
);

it('cancela somente o pedido pendente, preservando histórico e rejeitando disputa', async () => {
  const { service, db } = setup();
  await service.cancel('t', 'r1', {}, staff);
  expect(db.ticketAcceptance.updateMany).toHaveBeenCalledWith({
    where: expect.objectContaining({
      id: 'r1',
      ticketId: 't',
      mode: 'REMOTE',
      status: 'PENDING',
    }),
    data: expect.objectContaining({
      status: 'CANCELLED',
      cancelledById: 'tech',
      cancelledAt: expect.any(Date),
    }),
  });
  db.ticketAcceptance.updateMany.mockResolvedValue({ count: 0 });
  await expect(service.cancel('t', 'r1', {}, staff)).rejects.toThrow(
    ConflictException,
  );
});

it('não atribui ao novo solicitante o pedido pendente feito ao anterior', async () => {
  const { service, db } = setup();
  db.ticketAcceptance.findFirst.mockResolvedValue({
    id: 'r1',
    mode: 'REMOTE',
    status: 'PENDING',
    requesterId: 'anterior',
    requestedBy: { name: 'Técnico' },
  });
  const response = await service.read('t', staff);
  expect(response.requesterName).toBe('Solicitante anterior');
  expect(response.acceptance).not.toHaveProperty('requesterId');
  expect(response.acceptance).toMatchObject({
    id: 'r1',
    requestedByName: 'Técnico',
  });
  expect(
    db.ticketAcceptance.findFirst.mock.calls[0][0].select.requesterId,
  ).toBe(true);
});

it('não propaga argumentos de assinatura em exceção de escrita para o logger', async () => {
  const { service, db } = setup();
  db.ticketAcceptance.create.mockRejectedValue(
    new Error('strokes: [[dados da assinatura]]'),
  );
  await expect(service.create('t', signed, staff)).rejects.toThrow(
    'Não foi possível registrar o aceite.',
  );
});

it.each([false, true])(
  'mesa restrita exige vínculo na coleta e no cancelamento, RBAC granular %s',
  async (granular) => {
    const { db, service, flags } = setup();
    flags.isRbacPermissionOnly = () => granular;
    const desk = {
      listedGroupsOnly: true,
      allowCrossDeskInteraction: true,
      agents: [],
      agentGroups: [],
    };
    db.ticket.findFirst.mockResolvedValue({ ...ticket, serviceDesk: desk });
    expect(await service.read('t', staff)).toMatchObject({ canManage: false });
    expect(db.ticketAcceptance.findFirst.mock.calls[0][0].select.strokes).toBe(
      false,
    );
    await expect(service.create('t', remote, staff)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.create('t', signed, staff)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.cancel('t', 'r1', {}, staff)).rejects.toThrow(
      ForbiddenException,
    );
    expect(db.ticketAcceptance.create).not.toHaveBeenCalled();
    expect(db.ticketAcceptance.updateMany).not.toHaveBeenCalled();
    db.ticket.findFirst.mockResolvedValue({
      ...ticket,
      serviceDesk: { ...desk, agentGroups: [{ members: [staff] }] },
    });
    expect(await service.read('t', staff)).toMatchObject({ canManage: true });
    await service.create('t', remote, staff);
    expect(db.ticketAcceptance.create).toHaveBeenCalledTimes(1);
    db.ticket.findFirst.mockResolvedValue({
      ...ticket,
      serviceDesk: { ...desk, agents: [staff] },
    });
    await service.cancel('t', 'r1', {}, staff);
    expect(db.ticketAcceptance.updateMany).toHaveBeenCalledTimes(1);
  },
);
