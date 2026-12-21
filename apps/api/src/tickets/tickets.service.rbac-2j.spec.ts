import { ForbiddenException } from '@nestjs/common';
import { Role, TicketStatus } from '@prisma/client';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';
import { legacyMaskAccess } from '../comments/mask-access.testing';
import { TicketTransitionAccess } from './ticket-transition-access';
import { TicketsService } from './tickets.service';

/**
 * Lote 2j (#592), tracker #523: liberar PENDING_APPROVAL e `allowedStatuses` do findOne por permissao
 * atras da flag `rbac-permission-only`, no service real. Com os grupos padrao os dois modos coincidem;
 * grupos fora do padrao so mudam o modo ligado. A decisao e assincrona: um `await` esquecido viraria
 * Promise (truthy), por isso ha casos em que a permissao NEGA.
 */
const roles = [
  Role.ADMIN,
  Role.AGENT_MASTER,
  Role.AGENT,
  Role.CLIENT_MASTER,
  Role.CLIENT,
] as const;
const modes = [
  ['flag desligada', false],
  ['flag ligada', true],
] as const;
const releasers: Role[] = [Role.ADMIN, Role.AGENT_MASTER, Role.CLIENT_MASTER];
const actor = (role: Role) => ({
  id: `u-${role}`,
  role,
  organizationId: 'org-1',
});
const defaultGrants = () =>
  Object.fromEntries(
    roles.map((role) => [
      `u-${role}`,
      DEFAULT_PERMISSION_GROUPS[role].permissions,
    ]),
  );

const ticketRow = (role: Role, status: TicketStatus) => ({
  id: 't1',
  status,
  serviceDeskId: 'd1',
  requesterId: `u-${role}`,
  requester: { organizationId: 'org-1' },
  serviceDesk:
    role === Role.AGENT || role === Role.AGENT_MASTER
      ? { agents: [{ id: `u-${role}` }], agentGroups: [] }
      : null,
  stage: null,
  csatToken: 'tok',
  slaPausedAt: null,
  slaAccumulatedPauseTime: 0,
  createdAt: new Date('2030-01-01T00:00:00Z'),
  responseDeadline: null,
  resolveDeadline: null,
});

const setup = (
  flagOn: boolean,
  role: Role,
  status: TicketStatus,
  grants: Record<string, string[]> = defaultGrants(),
) => {
  const prisma: any = {
    ticket: {
      findUnique: jest.fn(async () => ticketRow(role, status)),
      count: jest.fn(async () => 1),
      update: jest.fn(async () => ({
        id: 't1',
        requester: { email: 'r@exemplo.test' },
      })),
    },
    serviceDesk: { findUnique: jest.fn(async () => null) },
    ticketAudit: { create: jest.fn(async () => ({})) },
    // GH-710: mutações envolvem update+audit numa $transaction.
    $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(prisma)),
  };
  const flags = { isRbacPermissionOnly: () => flagOn } as any;
  // Assincrona de verdade: sem `await` no service a decisao seria uma Promise (truthy).
  const hasPermission = jest.fn(async (id: string, ...keys: string[]) =>
    (grants[id] ?? []).some((k) => keys.includes(k)),
  );
  const transitionAccess = new TicketTransitionAccess(flags, {
    hasPermission,
  } as any);
  const scope: any = {
    isPermissionOnly: () => flagOn,
    ticketWhere: async () => ({}),
  };
  const service = new TicketsService(
    prisma,
    { emit: jest.fn() } as any,
    legacyMaskAccess(),
    transitionAccess,
    undefined,
    scope,
  );
  return { prisma, service, hasPermission };
};

describe.each(modes)(
  'liberar PENDING_APPROVAL com grupos padrao: %s',
  (_label, flagOn) => {
    it.each(roles)(
      '%s: libera so ADMIN, AGENT_MASTER e CLIENT_MASTER',
      async (role) => {
        const { service, prisma } = setup(
          flagOn,
          role,
          TicketStatus.PENDING_APPROVAL,
        );
        const attempt = service.changeStatus(
          't1',
          TicketStatus.IN_PROGRESS,
          actor(role),
        );
        if (releasers.includes(role)) {
          await expect(attempt).resolves.toBeDefined();
          expect(prisma.ticket.update).toHaveBeenCalled();
        } else {
          await expect(attempt).rejects.toThrow(ForbiddenException);
          expect(prisma.ticket.update).not.toHaveBeenCalled();
        }
      },
    );
  },
);

describe.each(modes)(
  'allowedStatuses do findOne com grupos padrao: %s',
  (_label, flagOn) => {
    it.each(roles)('%s: recebe a lista exceto o CLIENT', async (role) => {
      const { service } = setup(flagOn, role, TicketStatus.OPEN);
      const ticket = (await service.findOne('t1', actor(role))) as any;
      if (role === Role.CLIENT) expect(ticket.allowedStatuses).toBeUndefined();
      else
        expect(ticket.allowedStatuses).toEqual([
          TicketStatus.IN_PROGRESS,
          TicketStatus.ESCALATED,
        ]);
    });

    it.each(roles.filter((role) => role !== Role.CLIENT))(
      '%s: a lista de PENDING_APPROVAL segue a mesma regra do PATCH',
      async (role) => {
        const { service } = setup(flagOn, role, TicketStatus.PENDING_APPROVAL);
        const ticket = (await service.findOne('t1', actor(role))) as any;
        expect(ticket.allowedStatuses).toEqual(
          releasers.includes(role)
            ? [TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED]
            : [],
        );
      },
    );
  },
);

describe('flag ligada: so a permissao decide (grupos fora do padrao)', () => {
  it('AGENT com RELEASE_PENDING_APPROVAL_TICKETS libera e ve a saida na lista', async () => {
    const grants = {
      'u-AGENT': ['RELEASE_PENDING_APPROVAL_TICKETS', 'VIEW_ALLOWED_STATUSES'],
    };
    const { service } = setup(
      true,
      Role.AGENT,
      TicketStatus.PENDING_APPROVAL,
      grants,
    );
    await expect(
      service.changeStatus('t1', TicketStatus.RESOLVED, actor(Role.AGENT)),
    ).resolves.toBeDefined();
    expect(
      ((await service.findOne('t1', actor(Role.AGENT))) as any).allowedStatuses,
    ).toEqual([TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED]);
  });

  it('ADMIN sem RELEASE_PENDING_APPROVAL_TICKETS nao libera (sem bypass do perfil)', async () => {
    const { service, prisma } = setup(
      true,
      Role.ADMIN,
      TicketStatus.PENDING_APPROVAL,
      { 'u-ADMIN': ['EDIT_TICKETS'] },
    );
    await expect(
      service.changeStatus('t1', TicketStatus.IN_PROGRESS, actor(Role.ADMIN)),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('ADMIN sem VIEW_ALLOWED_STATUSES nao recebe a lista; CLIENT com a chave recebe', async () => {
    const admin = setup(true, Role.ADMIN, TicketStatus.OPEN, {
      'u-ADMIN': ['EDIT_TICKETS'],
    });
    expect(
      ((await admin.service.findOne('t1', actor(Role.ADMIN))) as any)
        .allowedStatuses,
    ).toBeUndefined();
    const client = setup(true, Role.CLIENT, TicketStatus.OPEN, {
      'u-CLIENT': ['VIEW_ALLOWED_STATUSES'],
    });
    expect(
      ((await client.service.findOne('t1', actor(Role.CLIENT))) as any)
        .allowedStatuses,
    ).toEqual([TicketStatus.IN_PROGRESS, TicketStatus.ESCALATED]);
  });

  it('a lista (leitura) usa a decisao de liberar: ADMIN sem a chave ve lista vazia em PENDING_APPROVAL', async () => {
    const { service } = setup(true, Role.ADMIN, TicketStatus.PENDING_APPROVAL, {
      'u-ADMIN': ['VIEW_ALLOWED_STATUSES'],
    });
    expect(
      ((await service.findOne('t1', actor(Role.ADMIN))) as any).allowedStatuses,
    ).toEqual([]);
  });
});

describe('flag desligada: so o perfil decide e as chaves nem sao consultadas', () => {
  it('AGENT com as duas chaves continua sem liberar PENDING_APPROVAL', async () => {
    const grants = {
      'u-AGENT': ['RELEASE_PENDING_APPROVAL_TICKETS', 'VIEW_ALLOWED_STATUSES'],
    };
    const { service, hasPermission } = setup(
      false,
      Role.AGENT,
      TicketStatus.PENDING_APPROVAL,
      grants,
    );
    await expect(
      service.changeStatus('t1', TicketStatus.IN_PROGRESS, actor(Role.AGENT)),
    ).rejects.toThrow(ForbiddenException);
    expect(hasPermission).not.toHaveBeenCalled();
  });

  it('CLIENT com VIEW_ALLOWED_STATUSES continua sem a lista', async () => {
    const { service } = setup(false, Role.CLIENT, TicketStatus.OPEN, {
      'u-CLIENT': ['VIEW_ALLOWED_STATUSES'],
    });
    expect(
      ((await service.findOne('t1', actor(Role.CLIENT))) as any)
        .allowedStatuses,
    ).toBeUndefined();
  });
});

describe.each(modes)(
  'o clone de withTransaction mantem a decisao: %s',
  (_label, flagOn) => {
    it('changeStatus pelo clone: AGENT com a chave so libera com a flag ligada', async () => {
      const grants = { 'u-AGENT': ['RELEASE_PENDING_APPROVAL_TICKETS'] };
      const { service, prisma } = setup(
        flagOn,
        Role.AGENT,
        TicketStatus.PENDING_APPROVAL,
        grants,
      );
      const attempt = service
        .withTransaction(prisma, [])
        .changeStatus('t1', TicketStatus.IN_PROGRESS, actor(Role.AGENT));
      if (flagOn) await expect(attempt).resolves.toBeDefined();
      else await expect(attempt).rejects.toThrow(ForbiddenException);
    });

    it('changeStatus pelo clone: ADMIN sem a chave so e barrado com a flag ligada', async () => {
      const { service, prisma } = setup(
        flagOn,
        Role.ADMIN,
        TicketStatus.PENDING_APPROVAL,
        { 'u-ADMIN': ['EDIT_TICKETS'] },
      );
      const attempt = service
        .withTransaction(prisma, [])
        .changeStatus('t1', TicketStatus.IN_PROGRESS, actor(Role.ADMIN));
      if (flagOn) await expect(attempt).rejects.toThrow(ForbiddenException);
      else await expect(attempt).resolves.toBeDefined();
    });

    it('findOne pelo clone: ADMIN sem VIEW_ALLOWED_STATUSES so perde a lista com a flag ligada', async () => {
      const { service, prisma } = setup(flagOn, Role.ADMIN, TicketStatus.OPEN, {
        'u-ADMIN': ['EDIT_TICKETS'],
      });
      const ticket = (await service
        .withTransaction(prisma, [])
        .findOne('t1', actor(Role.ADMIN))) as any;
      expect(ticket.allowedStatuses === undefined).toBe(flagOn);
    });
  },
);
