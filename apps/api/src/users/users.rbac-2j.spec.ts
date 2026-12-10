import { Role } from '@prisma/client';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';
import { UserAccess } from './user-access';
import { UsersService } from './users.service';

/**
 * Lote 2j (#592), tracker #523: o ramo "ve todos os atendentes" de findAgents (VIEW_AGENT_DIRECTORY)
 * nos dois modos da flag `rbac-permission-only`. Desde a #711 (decisao do dono na #498), a equipe inteira
 * (ADMIN, AGENT_MASTER, AGENT) ve todos os atendentes; os clientes seguem pelas mesas que enxergam.
 */
const team: Role[] = [Role.ADMIN, Role.AGENT_MASTER, Role.AGENT];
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
const actor = (role: Role) => ({ id: `u-${role}`, role });
const defaultGrants = () =>
  Object.fromEntries(
    roles.map((r) => [`u-${r}`, DEFAULT_PERMISSION_GROUPS[r].permissions]),
  );

const setup = (
  flagOn: boolean,
  grants: Record<string, string[]> = defaultGrants(),
) => {
  const hasPermission = jest.fn(async (id: string, ...keys: string[]) =>
    (grants[id] ?? []).some((k) => keys.includes(k)),
  );
  const prisma: any = {
    user: { findMany: jest.fn(async () => []) },
    // O ator sem a chave cai no escopo por mesas: uma mesa com um atendente.
    serviceDesk: {
      findMany: jest.fn(async () => [
        { agents: [{ id: 'a-1' }], agentGroups: [] },
      ]),
    },
  };
  const flags = { isRbacPermissionOnly: () => flagOn } as any;
  const access = new UserAccess(flags, { hasPermission } as any);
  return { prisma, hasPermission, service: new UsersService(prisma, access) };
};
const sawAllAgents = (prisma: any) =>
  prisma.serviceDesk.findMany.mock.calls.length === 0;

describe.each(modes)('findAgents com grupos padrao: %s', (_label, flagOn) => {
  it.each(roles)(
    '%s: ve todos os atendentes so se for da equipe',
    async (role) => {
      const { service, prisma } = setup(flagOn);
      await service.findAgents(actor(role));
      expect(sawAllAgents(prisma)).toBe(team.includes(role));
      if (!team.includes(role))
        expect(prisma.user.findMany.mock.calls[0][0].where.id).toEqual({
          in: ['a-1'],
        });
    },
  );
});

describe('flag ligada: so VIEW_AGENT_DIRECTORY decide', () => {
  it('AGENT_MASTER com a chave ve todos os atendentes', async () => {
    const { service, prisma, hasPermission } = setup(true, {
      'u-AGENT_MASTER': ['VIEW_AGENT_DIRECTORY'],
    });
    await service.findAgents(actor(Role.AGENT_MASTER));
    expect(sawAllAgents(prisma)).toBe(true);
    expect(hasPermission).toHaveBeenCalledWith(
      'u-AGENT_MASTER',
      'VIEW_AGENT_DIRECTORY',
    );
  });

  it('ADMIN sem a chave cai no escopo por mesas (sem bypass do perfil)', async () => {
    const { service, prisma } = setup(true, { 'u-ADMIN': ['EDIT_TICKETS'] });
    await service.findAgents(actor(Role.ADMIN));
    expect(sawAllAgents(prisma)).toBe(false);
  });
});

describe('flag ligada sem o servico de permissoes (dependencia @Optional ausente)', () => {
  it('nega a lista completa: fail-closed, nunca cai no perfil', async () => {
    const access = new UserAccess({ isRbacPermissionOnly: () => true } as any);
    await expect(access.canViewAgentDirectory(actor(Role.ADMIN))).resolves.toBe(
      false,
    );
  });
});

describe('UsersService sem o UserAccess (specs e modulos que o montam a mao): segue por perfil', () => {
  it('ADMIN e AGENT veem todos os atendentes e CLIENT_MASTER fica restrito as mesas', async () => {
    const { prisma } = setup(true);
    const service = new UsersService(prisma);
    await service.findAgents(actor(Role.ADMIN));
    expect(sawAllAgents(prisma)).toBe(true);
    await service.findAgents(actor(Role.AGENT));
    expect(sawAllAgents(prisma)).toBe(true);
    await service.findAgents(actor(Role.CLIENT_MASTER));
    expect(sawAllAgents(prisma)).toBe(false);
  });
});

describe('flag desligada: so o perfil decide e a permissao nem e consultada', () => {
  it('CLIENT_MASTER com a chave continua restrito as mesas', async () => {
    const { service, prisma, hasPermission } = setup(false, {
      'u-CLIENT_MASTER': ['VIEW_AGENT_DIRECTORY'],
    });
    await service.findAgents(actor(Role.CLIENT_MASTER));
    expect(sawAllAgents(prisma)).toBe(false);
    expect(hasPermission).not.toHaveBeenCalled();
  });

  it('AGENT ve todos mesmo sem a chave (#711)', async () => {
    const { service, prisma } = setup(false, { 'u-AGENT': [] });
    await service.findAgents(actor(Role.AGENT));
    expect(sawAllAgents(prisma)).toBe(true);
  });

  it('ADMIN ve todos mesmo sem a chave', async () => {
    const { service, prisma } = setup(false, { 'u-ADMIN': [] });
    await service.findAgents(actor(Role.ADMIN));
    expect(sawAllAgents(prisma)).toBe(true);
  });
});
