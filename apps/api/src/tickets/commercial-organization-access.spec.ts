import { Role } from '@prisma/client';
import { DeskScope } from '../service-desks/desk-policy';
import { CommercialOrganizationAccess } from './commercial-organization-access';

const BILLING = 'MANAGE_BILLING';

function setup(options: {
  flag?: boolean;
  permissionOnly?: boolean;
  scope?: DeskScope;
  held?: string[];
}) {
  const { flag = true, permissionOnly = false, scope = 'ALL' } = options;
  const hasPermission = jest.fn(async (_userId: string, key: string) =>
    (options.held ?? []).includes(key),
  );
  const access = new CommercialOrganizationAccess(
    {
      isEnabled: () => flag,
      isRbacPermissionOnly: () => permissionOnly,
    } as never,
    { hasPermission } as never,
    { resolve: async () => ({ canUseInternalDesks: true, scope }) } as never,
  );
  return (role: Role) => access.canChoose({ id: 'u-1', role } as never);
}

// AC-03 e AC-07 da #1051.
describe('CommercialOrganizationAccess', () => {
  it.each<[string, Parameters<typeof setup>[0], Role, boolean]>([
    ['legado: ADMIN sem permissão', {}, Role.ADMIN, true],
    ['legado: AGENT com permissão', { held: [BILLING] }, Role.AGENT, true],
    ['legado: AGENT sem permissão', {}, Role.AGENT, false],
    [
      'legado: AGENT_MASTER com permissão, só nas mesas dele',
      { held: [BILLING], scope: 'ASSIGNED' },
      Role.AGENT_MASTER,
      true,
    ],
    [
      'só permissões: ADMIN sem permissão',
      { permissionOnly: true },
      Role.ADMIN,
      false,
    ],
    [
      'só permissões: ADMIN com permissão',
      { permissionOnly: true, held: [BILLING] },
      Role.ADMIN,
      true,
    ],
    ['CLIENT com permissão', { held: [BILLING] }, Role.CLIENT, false],
    [
      'CLIENT_MASTER com permissão, só permissões',
      { held: [BILLING], permissionOnly: true },
      Role.CLIENT_MASTER,
      false,
    ],
    ['alcance NONE', { scope: 'NONE' }, Role.ADMIN, false],
    ['alcance ORGANIZATION', { scope: 'ORGANIZATION' }, Role.ADMIN, false],
    ['funcionalidade desligada', { flag: false }, Role.ADMIN, false],
  ])('%s', async (_case, options, role, allowed) => {
    await expect(setup(options)(role)).resolves.toBe(allowed);
  });
});
