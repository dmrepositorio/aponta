import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role, TicketPriority } from '@prisma/client';
import {
  fakeTicketOperationContext,
  prismaKnownRequestError,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import {
  assignTicket,
  changeTicketServiceDesk,
  findTicketAudits,
  updateTicket,
  unassignTicket,
  updateTicketParent,
} from './ticket-field-updates';

const admin = ticketOperationAdmin;

describe('updateTicketParent (#605)', () => {
  /** Chamados por id; a busca por protocolo procura no mesmo mapa. */
  function setup(
    rows: Record<
      string,
      { id: string; protocol?: string; parentTicketId?: string | null }
    >,
  ) {
    const findUnique = jest.fn(async ({ where }) => {
      if (where.protocol) {
        return (
          Object.values(rows).find((r) => r.protocol === where.protocol) ?? null
        );
      }
      return rows[where.id] ?? null;
    });
    return fakeTicketOperationContext({
      ticket: {
        findUnique,
        update: jest.fn().mockImplementation(async (args) => args),
      },
    });
  }

  it('confere a visibilidade pelo findOne do service antes de tudo', async () => {
    const { ctx, findOne, prisma } = setup({});
    findOne.mockRejectedValue(new NotFoundException('sem acesso'));
    await expect(updateTicketParent(ctx, 't1', 'AP-1', admin)).rejects.toThrow(
      'sem acesso',
    );
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it.each([null, undefined, ''])(
    'protocolo %p desvincula o pai',
    async (parent) => {
      const { ctx, prisma } = setup({});
      await updateTicketParent(ctx, 't1', parent, admin);
      expect(prisma.ticket.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: { parentTicketId: null },
      });
    },
  );

  it('procura o pai pelo protocolo em maiúsculas e vincula', async () => {
    const { ctx, prisma } = setup({
      p1: { id: 'p1', protocol: 'AP-2026-0001', parentTicketId: null },
    });
    await updateTicketParent(ctx, 't1', 'ap-2026-0001', admin);
    expect(prisma.ticket.findUnique).toHaveBeenCalledWith({
      where: { protocol: 'AP-2026-0001' },
    });
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { parentTicketId: 'p1' },
    });
  });

  it('pai inexistente: 404 com o protocolo pedido', async () => {
    const { ctx } = setup({});
    await expect(updateTicketParent(ctx, 't1', 'AP-9', admin)).rejects.toThrow(
      new NotFoundException("Parent ticket 'AP-9' not found"),
    );
  });

  it('chamado não pode ser pai de si mesmo', async () => {
    const { ctx, prisma } = setup({ t1: { id: 't1', protocol: 'AP-1' } });
    await expect(
      updateTicketParent(ctx, 't1', 'AP-1', admin),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('recusa ciclo: o pai escolhido descende do chamado', async () => {
    const { ctx, prisma } = setup({
      neto: { id: 'neto', protocol: 'AP-3', parentTicketId: 'filho' },
      filho: { id: 'filho', parentTicketId: 't1' },
    });
    await expect(updateTicketParent(ctx, 't1', 'AP-3', admin)).rejects.toThrow(
      /Cyclic relationship detected/,
    );
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('sobe a cadeia de ancestrais sem ciclo e vincula', async () => {
    const { ctx, prisma } = setup({
      neto: { id: 'neto', protocol: 'AP-3', parentTicketId: 'filho' },
      filho: { id: 'filho', parentTicketId: 'raiz' },
      raiz: { id: 'raiz', parentTicketId: null },
    });
    await updateTicketParent(ctx, 't1', 'AP-3', admin);
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { parentTicketId: 'neto' },
    });
  });

  it('ancestral sumido no meio da cadeia encerra a subida', async () => {
    const { ctx, prisma } = setup({
      neto: { id: 'neto', protocol: 'AP-3', parentTicketId: 'apagado' },
    });
    await updateTicketParent(ctx, 't1', 'AP-3', admin);
    expect(prisma.ticket.update).toHaveBeenCalled();
  });
});

describe('changeTicketServiceDesk (#605)', () => {
  function setup(existing: unknown, target: unknown, initialStage: unknown) {
    const result = fakeTicketOperationContext({
      ticket: {
        findUnique: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockImplementation(async (args) => args.data),
      },
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(target) },
      ticketStage: { findFirst: jest.fn().mockResolvedValue(initialStage) },
    });
    // GH-710: findOne agora é o ponto de entrada; reflete o existing.
    if (existing) result.findOne.mockResolvedValue(existing);
    return result;
  }

  it('chamado inexistente: 404', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, findOne } = setup(null, null, null);
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(
      changeTicketServiceDesk(ctx, 't1', 'd2', admin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('mesma mesa: devolve o chamado sem gravar nem auditar', async () => {
    const existing = { id: 't1', serviceDeskId: 'd1' };
    const { ctx, prisma } = setup(existing, null, null);
    await expect(changeTicketServiceDesk(ctx, 't1', 'd1', admin)).resolves.toBe(
      existing,
    );
    expect(prisma.ticket.update).not.toHaveBeenCalled();
    expect(prisma.ticketAudit.create).not.toHaveBeenCalled();
  });

  it('mesa de destino inexistente: 400 com o id', async () => {
    const { ctx } = setup({ id: 't1', serviceDeskId: 'd1' }, null, null);
    await expect(
      changeTicketServiceDesk(ctx, 't1', 'd2', admin),
    ).rejects.toThrow(
      new BadRequestException(
        'Invalid serviceDeskId: service desk d2 does not exist',
      ),
    );
  });

  it('mesa sem estágio inicial deixa o chamado sem estágio', async () => {
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1' },
      { id: 'd2' },
      null,
    );
    await changeTicketServiceDesk(ctx, 't1', 'd2', admin);
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { serviceDeskId: 'd2', stageId: null },
    });
    expect(prisma.ticketAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'SERVICE_DESK_CHANGED',
        prevVal: 'd1',
        newVal: 'd2',
        ticketId: 't1',
        userId: 'admin-1',
      },
    });
  });
});

describe('updateTicket (#605)', () => {
  it('chamado inexistente: 404', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, findOne } = fakeTicketOperationContext({
      ticket: { findUnique: jest.fn().mockResolvedValue(null) },
    });
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(updateTicket(ctx, 't1', {}, admin)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('prioridade nova sem a mesa no banco recalcula pelos prazos globais', async () => {
    const createdAt = new Date('2026-01-05T12:00:00.000Z');
    const ticket = {
      id: 't1',
      serviceDeskId: 'd1',
      priority: TicketPriority.LOW,
      createdAt,
    };
    const { ctx, prisma, findOne } = fakeTicketOperationContext({
      ticket: {
        findUnique: jest.fn().mockResolvedValue(ticket),
        update: jest.fn().mockImplementation(async (args) => args.data),
      },
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(null) },
    });
    // GH-710: findOne é o ponto de entrada.
    findOne.mockResolvedValue(ticket);
    const data = (await updateTicket(
      ctx,
      't1',
      { priority: TicketPriority.CRITICAL },
      admin,
    )) as unknown as { resolveDeadline: Date };
    expect(data.resolveDeadline.getTime() - createdAt.getTime()).toBe(
      4 * 3_600_000,
    );
    expect(prisma.ticketAudit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'PRIORITY_CHANGED',
        prevVal: 'LOW',
        newVal: 'CRITICAL',
      }),
    });
  });
});

describe('assignTicket (#605)', () => {
  function setup(updateError: Error) {
    const ticket = { id: 't1', serviceDeskId: 'd1' };
    const result = fakeTicketOperationContext({
      ticket: {
        findUnique: jest.fn().mockResolvedValue(ticket),
        update: jest.fn().mockRejectedValue(updateError),
      },
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(null) },
    });
    // GH-710: findOne é o ponto de entrada.
    result.findOne.mockResolvedValue(ticket);
    return result;
  }

  it('responsável inexistente (chave estrangeira): 400 com o id', async () => {
    const { ctx, emit } = setup(prismaKnownRequestError('P2003'));
    await expect(assignTicket(ctx, 't1', 'u9', admin)).rejects.toThrow(
      new BadRequestException('Invalid agentId: user u9 does not exist'),
    );
    expect(emit).not.toHaveBeenCalled();
  });

  it('outro erro do banco sobe como veio', async () => {
    const boom = new Error('banco caiu');
    const { ctx } = setup(boom);
    await expect(assignTicket(ctx, 't1', 'u9', admin)).rejects.toBe(boom);
  });
});

describe('findTicketAudits (#605)', () => {
  it('nega chamado inexistente ou fora do escopo antes de consultar eventos', async () => {
    const { ctx, findOne, prisma } = fakeTicketOperationContext({
      ticket: { findUnique: jest.fn().mockResolvedValue({ id: 't1' }) },
      ticketAudit: { findMany: jest.fn().mockResolvedValue([]) },
    });
    findOne.mockRejectedValue(new NotFoundException());
    await expect(findTicketAudits(ctx, 't1', admin)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticketAudit.findMany).not.toHaveBeenCalled();
  });

  it.each([Role.CLIENT, Role.CLIENT_MASTER])(
    'oculta o histórico interno de %s',
    async (role) => {
      const { ctx, prisma } = fakeTicketOperationContext({
        ticket: { findUnique: jest.fn().mockResolvedValue({}) },
        ticketAudit: { findMany: jest.fn().mockResolvedValue([]) },
      });
      await expect(
        findTicketAudits(ctx, 't1', { ...admin, role }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.ticketAudit.findMany).not.toHaveBeenCalled();
    },
  );

  it('respeita a seção desativada na mesa', async () => {
    const { ctx, findOne, prisma } = fakeTicketOperationContext({
      ticket: { findUnique: jest.fn().mockResolvedValue({}) },
      ticketAudit: { findMany: jest.fn().mockResolvedValue([]) },
    });
    findOne.mockResolvedValue({
      serviceDesk: { ticketSections: [{ key: 'HISTORY', enabled: false }] },
    });
    await expect(findTicketAudits(ctx, 't1', admin)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.ticketAudit.findMany).not.toHaveBeenCalled();
  });

  it('devolve a trilha do mais antigo ao mais novo, com o nome de quem agiu', async () => {
    const trail = [{ id: 'a1' }];
    const { ctx, prisma } = fakeTicketOperationContext({
      ticket: { findUnique: jest.fn().mockResolvedValue({ id: 't1' }) },
      ticketAudit: { findMany: jest.fn().mockResolvedValue(trail) },
    });
    await expect(findTicketAudits(ctx, 't1', admin)).resolves.toBe(trail);
    expect(prisma.ticketAudit.findMany).toHaveBeenCalledWith({
      where: { ticketId: 't1' },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { name: true } } },
    });
  });
});

describe('unassignTicket (#708)', () => {
  function setup(existing: unknown, desk: unknown = null) {
    const result = fakeTicketOperationContext({
      ticket: {
        findUnique: jest.fn().mockResolvedValue(existing),
        update: jest
          .fn()
          .mockImplementation(async (args) => ({ id: 't1', ...args.data })),
      },
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(desk) },
    });
    // GH-710: findOne é o ponto de entrada; reflete o existing.
    if (existing) result.findOne.mockResolvedValue(existing);
    return result;
  }

  it('chamado inexistente: 404 sem gravar', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, prisma, findOne } = setup(null);
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(unassignTicket(ctx, 't1', admin)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('mesa restrita barra atendente fora da lista, como no assign', async () => {
    const agent = { id: 'ag-1', role: Role.AGENT } as typeof admin;
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1', agentId: 'ag-7' },
      { listedGroupsOnly: true, agents: [], agentGroups: [] },
    );
    await expect(unassignTicket(ctx, 't1', agent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('tira o atendente e grava UNASSIGNED com o anterior, sem o e-mail de atribuição', async () => {
    const { ctx, prisma, emit } = setup({
      id: 't1',
      serviceDeskId: 'd1',
      agentId: 'ag-7',
    });
    await expect(unassignTicket(ctx, 't1', admin)).resolves.toEqual({
      id: 't1',
      agentId: null,
    });
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { agentId: null },
    });
    expect(prisma.ticketAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'UNASSIGNED',
        prevVal: 'ag-7',
        newVal: null,
        ticketId: 't1',
        userId: admin.id,
      },
    });
    expect(emit).not.toHaveBeenCalled();
  });

  it('chamado já sem atendente: devolve o chamado sem gravar nem auditar', async () => {
    const existing = { id: 't1', serviceDeskId: 'd1', agentId: null };
    const { ctx, prisma } = setup(existing);
    await expect(unassignTicket(ctx, 't1', admin)).resolves.toBe(existing);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
    expect(prisma.ticketAudit.create).not.toHaveBeenCalled();
  });
});
