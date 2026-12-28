import { Role } from '@prisma/client';
import { FEATURE_FLAGS } from '../feature-flags/feature-flags';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import { DeskScope } from '../service-desks/desk-policy';
import { CommercialCreationAccess } from './commercial-creation-access';

describe('Empresa comercial na abertura (#1054)', () => {
  it.each<[Role, DeskScope, boolean, boolean, boolean]>([
    ['ADMIN', 'ALL', false, false, true],
    ['ADMIN', 'ALL', true, false, false],
    ['ADMIN', 'ALL', true, true, true],
    ['AGENT', 'ASSIGNED', false, true, true],
    ['AGENT_MASTER', 'ALL', true, true, true],
    ['AGENT', 'ALL', false, false, false],
    ['AGENT_MASTER', 'ASSIGNED', true, false, false],
    ['CLIENT', 'ALL', false, true, false],
    ['CLIENT_MASTER', 'ALL', true, true, false],
    ['AGENT', 'NONE', true, true, false],
    ['AGENT_MASTER', 'ORGANIZATION', true, true, false],
  ])(
    '%s com escopo %s, RBAC exclusivo %s e permissão comercial %s permite atribuir = %s',
    async (role, scope, exclusive, canBill, allowed) => {
      const flags = new FeatureFlagsService(FEATURE_FLAGS, {
        FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE: 'true',
        FEATURE_RBAC_PERMISSION_ONLY: String(exclusive),
      });
      const hasPermission = jest.fn().mockResolvedValue(canBill);
      const access = new CommercialCreationAccess(flags, {
        hasPermission,
      } as unknown as PermissionsService);
      expect(
        await access.permits(
          { id: 'actor', role },
          { scope, canUseInternalDesks: true },
        ),
      ).toBe(allowed);
      if (hasPermission.mock.calls.length)
        expect(hasPermission).toHaveBeenCalledWith('actor', 'MANAGE_BILLING');
    },
  );

  it('desliga por padrão antes de resolver permissões', async () => {
    const access = new CommercialCreationAccess(
      new FeatureFlagsService(FEATURE_FLAGS, {}),
      {} as PermissionsService,
    );
    expect(
      await access.permits(
        { id: 'actor', role: Role.ADMIN },
        { scope: 'ALL', canUseInternalDesks: true },
      ),
    ).toBe(false);
  });
});
