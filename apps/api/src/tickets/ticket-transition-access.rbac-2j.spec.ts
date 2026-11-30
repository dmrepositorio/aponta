import { Role } from '@prisma/client';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';
import { TicketTransitionAccess } from './ticket-transition-access';

/**
 * Lote 2j (#592), tracker #523: liberar PENDING_APPROVAL (RELEASE_PENDING_APPROVAL_TICKETS) e receber
 * `allowedStatuses` (VIEW_ALLOWED_STATUSES), nos dois modos da flag `rbac-permission-only`, com os grupos
 * padrao reais. Hoje libera ADMIN, AGENT_MASTER e CLIENT_MASTER; allowedStatuses so nao vai ao CLIENT.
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
const user = (role: Role) => ({ id: `u-${role}`, role });
const defaultGrants = () =>
  Object.fromEntries(
    roles.map((role) => [
      `u-${role}`,
      DEFAULT_PERMISSION_GROUPS[role].permissions,
    ]),
  );

const setup = (
  flagOn: boolean,
  grants: Record<string, string[]> = defaultGrants(),
) => {
  const hasPermission = jest.fn(async (id: string, ...keys: string[]) =>
    (grants[id] ?? []).some((k) => keys.includes(k)),
  );
  return {
    hasPermission,
    access: new TicketTransitionAccess(
      { isRbacPermissionOnly: () => flagOn } as any,
      { hasPermission } as any,
    ),
  };
};
const releasers: Role[] = [Role.ADMIN, Role.AGENT_MASTER, Role.CLIENT_MASTER];

describe.each(modes)('com grupos padrao: %s', (_label, flagOn) => {
  it.each(roles)(
    '%s: libera PENDING_APPROVAL so ADMIN, AGENT_MASTER e CLIENT_MASTER',
    async (role) => {
      const { access } = setup(flagOn);
      await expect(access.canReleasePendingApproval(user(role))).resolves.toBe(
        releasers.includes(role),
      );
    },
  );

  it.each(roles)('%s: recebe allowedStatuses exceto o CLIENT', async (role) => {
    const { access } = setup(flagOn);
    await expect(access.canViewAllowedStatuses(user(role))).resolves.toBe(
      role !== Role.CLIENT,
    );
  });
});

describe('flag desligada: so o perfil decide e a permissao nem e consultada', () => {
  it('AGENT com as duas chaves continua sem liberar PENDING_APPROVAL', async () => {
    const { access, hasPermission } = setup(false, {
      'u-AGENT': ['RELEASE_PENDING_APPROVAL_TICKETS', 'VIEW_ALLOWED_STATUSES'],
    });
    await expect(
      access.canReleasePendingApproval(user(Role.AGENT)),
    ).resolves.toBe(false);
    await expect(access.canViewAllowedStatuses(user(Role.AGENT))).resolves.toBe(
      true,
    );
    expect(hasPermission).not.toHaveBeenCalled();
  });

  it('CLIENT com VIEW_ALLOWED_STATUSES continua sem allowedStatuses', async () => {
    const { access } = setup(false, { 'u-CLIENT': ['VIEW_ALLOWED_STATUSES'] });
    await expect(
      access.canViewAllowedStatuses(user(Role.CLIENT)),
    ).resolves.toBe(false);
  });

  it('ADMIN libera mesmo sem a chave no grupo', async () => {
    const { access } = setup(false, { 'u-ADMIN': [] });
    await expect(
      access.canReleasePendingApproval(user(Role.ADMIN)),
    ).resolves.toBe(true);
  });
});

describe('flag ligada: so a permissao decide, sem olhar User.role', () => {
  it.each([Role.AGENT, Role.CLIENT])(
    '%s com RELEASE_PENDING_APPROVAL_TICKETS libera',
    async (role) => {
      const { access, hasPermission } = setup(true, {
        [`u-${role}`]: ['RELEASE_PENDING_APPROVAL_TICKETS'],
      });
      await expect(access.canReleasePendingApproval(user(role))).resolves.toBe(
        true,
      );
      expect(hasPermission).toHaveBeenCalledWith(
        `u-${role}`,
        'RELEASE_PENDING_APPROVAL_TICKETS',
      );
    },
  );

  it.each([Role.ADMIN, Role.AGENT_MASTER, Role.CLIENT_MASTER])(
    '%s sem a chave nao libera',
    async (role) => {
      const { access } = setup(true, {
        [`u-${role}`]: ['VIEW_ALLOWED_STATUSES'],
      });
      await expect(access.canReleasePendingApproval(user(role))).resolves.toBe(
        false,
      );
    },
  );

  it('CLIENT com VIEW_ALLOWED_STATUSES recebe a lista; ADMIN sem a chave nao', async () => {
    await expect(
      setup(true, {
        'u-CLIENT': ['VIEW_ALLOWED_STATUSES'],
      }).access.canViewAllowedStatuses(user(Role.CLIENT)),
    ).resolves.toBe(true);
    await expect(
      setup(true, {
        'u-ADMIN': ['EDIT_TICKETS'],
      }).access.canViewAllowedStatuses(user(Role.ADMIN)),
    ).resolves.toBe(false);
  });

  it('outra chave de aprovacao nao serve', async () => {
    const { access } = setup(true, {
      'u-AGENT': [
        'MANAGE_NEW_TICKET_AUTHORIZATION',
        'REVIEW_REOPEN_CLOSED_TICKETS',
      ],
    });
    await expect(
      access.canReleasePendingApproval(user(Role.AGENT)),
    ).resolves.toBe(false);
  });
});
