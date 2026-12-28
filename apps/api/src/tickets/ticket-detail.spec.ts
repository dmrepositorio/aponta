import { NotFoundException } from '@nestjs/common';
import { Role, TicketStatus } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { SCOPE_KEYS } from '../core/security/scope-resolver';
import { fakeTicketOperationContext } from '../testing/fake-ticket-operation-context';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { findTicketDetail } from './ticket-detail';

const user = (role: Role, organizationId: string | null = null) =>
  ({ id: 'u1', role, organizationId }) as CurrentUserPayload;

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 't1',
    requesterId: 'outro',
    status: TicketStatus.OPEN,
    createdAt: new Date(),
    responseDeadline: null,
    resolveDeadline: null,
    slaAccumulatedPauseTime: 0,
    slaPausedAt: null,
    requester: { organizationId: 'org-a' },
    serviceDesk: {
      id: 'd1',
      agents: [],
      agentGroups: [],
      allowCrossDeskInteraction: false,
    },
    stage: null,
    ...overrides,
  };
}

function setup(ticket: unknown) {
  return fakeTicketOperationContext({
    ticket: { findUnique: jest.fn().mockResolvedValue(ticket) },
    organization: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ acronym: 'abc', name: 'Empresa ABC' }),
    },
    worklog: { findMany: jest.fn().mockResolvedValue([]) },
  });
}

describe('findTicketDetail: visibilidade por perfil, flag desligada (#605)', () => {
  it('chamado inexistente: 404', async () => {
    const { ctx } = setup(null);
    await expect(
      findTicketDetail(ctx, 't1', user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('CLIENT_MASTER sem organização não vê chamado alheio', async () => {
    const { ctx } = setup(row({ requester: { organizationId: null } }));
    await expect(
      findTicketDetail(ctx, 't1', user(Role.CLIENT_MASTER, null)),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('CLIENT_MASTER vê o chamado da própria organização', async () => {
    const { ctx } = setup(row());
    await expect(
      findTicketDetail(ctx, 't1', user(Role.CLIENT_MASTER, 'org-a')),
    ).resolves.toMatchObject({ id: 't1' });
  });

  it('atendente sem vínculo com a mesa nem interação entre mesas: 404', async () => {
    const { ctx } = setup(
      row({
        serviceDesk: {
          agents: [],
          agentGroups: [{ members: [] }, {}],
          allowCrossDeskInteraction: false,
        },
      }),
    );
    await expect(
      findTicketDetail(ctx, 't1', user(Role.AGENT)),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('atendente membro de um grupo da mesa vê o chamado', async () => {
    const { ctx } = setup(
      row({
        serviceDesk: {
          agents: [],
          agentGroups: [{ members: [{ id: 'u1' }] }],
          allowCrossDeskInteraction: false,
        },
      }),
    );
    await expect(
      findTicketDetail(ctx, 't1', user(Role.AGENT_MASTER)),
    ).resolves.toMatchObject({ id: 't1' });
  });

  it('mesa com interação entre mesas libera o atendente', async () => {
    const { ctx } = setup(
      row({
        serviceDesk: {
          agents: [],
          agentGroups: [],
          allowCrossDeskInteraction: true,
        },
      }),
    );
    await expect(
      findTicketDetail(ctx, 't1', user(Role.AGENT)),
    ).resolves.toMatchObject({ id: 't1' });
  });
});

describe('findTicketDetail: resposta (#605)', () => {
  it('projeta somente nome e sigla do cliente comercial para a equipe interna', async () => {
    const { ctx } = setup(row());
    await findTicketDetail(ctx, 't1', user(Role.ADMIN));
    expect(ctx.prisma.ticket.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          commercialOrganization: { select: { acronym: true, name: true } },
        }),
      }),
    );
  });

  it.each([
    [SCOPE_KEYS.TICKETS_ORGANIZATION, false],
    [SCOPE_KEYS.TICKETS_OWN, false],
    [SCOPE_KEYS.TICKETS_DESKS, true],
    [SCOPE_KEYS.TICKETS_ALL, true],
  ] as const)(
    'respeita a visibilidade comercial do atendente com %s',
    async (permission, visible) => {
      const { ctx } = setup(
        row({ requesterId: 'u1', commercialOrganizationId: 'org-b' }),
      );
      ctx.scope = new ScopeAccess(
        { isRbacPermissionOnly: () => true } as ConstructorParameters<
          typeof ScopeAccess
        >[0],
        {
          getEffectivePermissions: async (_userId: string) =>
            new Set<string>([permission]),
        } as ConstructorParameters<typeof ScopeAccess>[1],
      );
      ctx.prisma.ticket.count = jest.fn().mockResolvedValue(1);
      const detail = await findTicketDetail(
        ctx,
        't1',
        user(Role.AGENT, 'org-a'),
      );
      if (visible) {
        expect(detail).toMatchObject({
          commercialOrganization: { acronym: 'abc', name: 'Empresa ABC' },
        });
        expect(ctx.prisma.organization.findUnique).toHaveBeenCalledWith({
          where: { id: 'org-b' },
          select: { acronym: true, name: true },
        });
      } else {
        expect(detail).not.toHaveProperty('commercialOrganization');
        expect(ctx.prisma.organization.findUnique).not.toHaveBeenCalled();
      }
      expect(ctx.prisma.ticket.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({ commercialOrganization: false }),
        }),
      );
    },
  );

  it('não consulta dados comerciais para cliente mestre do solicitante', async () => {
    const { ctx } = setup(row({ commercialOrganizationId: 'org-b' }));
    await findTicketDetail(ctx, 't1', user(Role.CLIENT_MASTER, 'org-a'));
    expect(ctx.prisma.ticket.findUnique).not.toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          commercialOrganization: expect.any(Object),
        }),
      }),
    );
  });

  it('lista os próximos estágios e não devolve vínculos da mesa nem do solicitante', async () => {
    const toStage = {
      id: 's2',
      name: 'Em análise',
      isFinal: false,
      position: 2,
    };
    const { ctx } = setup(
      row({
        stage: { id: 's1', transitionsFrom: [{ toStage }] },
        serviceDesk: {
          id: 'd1',
          agents: [{ id: 'u1' }],
          agentGroups: [],
          allowCrossDeskInteraction: false,
        },
      }),
    );
    const detail = (await findTicketDetail(
      ctx,
      't1',
      user(Role.ADMIN),
    )) as unknown as Record<string, unknown> & {
      serviceDesk: Record<string, unknown>;
    };
    expect(detail.nextStages).toEqual([toStage]);
    expect(detail.requester).toBeUndefined();
    expect(detail.serviceDesk.agents).toBeUndefined();
    expect(detail.serviceDesk.agentGroups).toBeUndefined();
    expect(detail.resolveSlaStatus).toBeNull();
  });

  it('chamado sem estágio devolve lista vazia de próximos estágios', async () => {
    const { ctx } = setup(row());
    const detail = (await findTicketDetail(
      ctx,
      't1',
      user(Role.ADMIN),
    )) as unknown as {
      nextStages: unknown[];
    };
    expect(detail.nextStages).toEqual([]);
  });
});
