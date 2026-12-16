import { Role } from '@prisma/client';
import { MaskAccess } from './mask-access';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';

/**
 * Lote 5a (issue 559): authorKindFor — classifica o autor de um comentário
 * como 'CLIENT' ou 'TEAM' para o campo authorKind da resposta.
 * Flag OFF: baseado em role. Flag ON: baseado em ACCESS_CLIENT_PORTAL.
 */

const roles = [
  Role.ADMIN,
  Role.AGENT_MASTER,
  Role.AGENT,
  Role.CLIENT_MASTER,
  Role.CLIENT,
] as const;

const build = (flagOn: boolean, grants: Record<string, string[]>) => {
  const hasPermission = jest.fn(async (userId: string, ...keys: string[]) =>
    (grants[userId] ?? []).some((k) => keys.includes(k)),
  );
  const access = new MaskAccess(
    { isRbacPermissionOnly: () => flagOn } as any,
    { hasPermission } as any,
  );
  return { access, hasPermission };
};

const defaultGrants = () =>
  Object.fromEntries(
    roles.map((role) => [
      `u-${role}`,
      DEFAULT_PERMISSION_GROUPS[role].permissions,
    ]),
  );

const user = (role: Role) => ({ id: `u-${role}`, role });

describe('MaskAccess.authorKindFor — Lote 5a', () => {
  describe('flag desligada: derivado do role', () => {
    it.each(roles)('%s: authorKind correto', async (role) => {
      const { access } = build(false, defaultGrants());
      const expected =
        role === Role.CLIENT || role === Role.CLIENT_MASTER ? 'CLIENT' : 'TEAM';
      expect(await access.authorKindFor(user(role))).toBe(expected);
    });
  });

  describe('flag ligada: derivado de ACCESS_CLIENT_PORTAL', () => {
    it.each(roles)('%s com grupos padrão: authorKind correto', async (role) => {
      const { access } = build(true, defaultGrants());
      const grants = DEFAULT_PERMISSION_GROUPS[role].permissions;
      const expected = grants.includes('ACCESS_CLIENT_PORTAL')
        ? 'CLIENT'
        : 'TEAM';
      expect(await access.authorKindFor(user(role))).toBe(expected);
    });

    it('AGENT sem ACCESS_CLIENT_PORTAL customizado é TEAM', async () => {
      const { access } = build(true, { 'u-AGENT': [] });
      expect(await access.authorKindFor(user(Role.AGENT))).toBe('TEAM');
    });

    it('CLIENT sem ACCESS_CLIENT_PORTAL customizado é TEAM (incomum, mas correto)', async () => {
      const { access } = build(true, { 'u-CLIENT': [] });
      expect(await access.authorKindFor(user(Role.CLIENT))).toBe('TEAM');
    });

    it('AGENT com ACCESS_CLIENT_PORTAL customizado é CLIENT', async () => {
      const { access } = build(true, {
        'u-AGENT': ['ACCESS_CLIENT_PORTAL'],
      });
      expect(await access.authorKindFor(user(Role.AGENT))).toBe('CLIENT');
    });
  });
});
