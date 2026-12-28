import { Role } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import { DeskActor } from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';

@Injectable()
export class CommercialCreationAccess {
  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly permissions: PermissionsService,
  ) {}

  async permits(user: CurrentUserPayload, actor: DeskActor): Promise<boolean> {
    if (!this.flags.isEnabled('ticket-commercial-organization-on-create'))
      return false;
    if (actor.scope !== 'ALL' && actor.scope !== 'ASSIGNED') return false;
    if (
      user.role !== Role.ADMIN &&
      user.role !== Role.AGENT &&
      user.role !== Role.AGENT_MASTER
    )
      return false;
    if (user.role === Role.ADMIN && !this.flags.isRbacPermissionOnly())
      return true;
    return this.permissions.hasPermission(user.id, 'MANAGE_BILLING');
  }
}
