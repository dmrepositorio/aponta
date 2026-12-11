import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { PERMISSIONS_KEY } from '../decorators/require-permission.decorator';
import { PermissionsService } from '../../permissions/permissions.service';
import { FeatureFlagsService } from '../../feature-flags/feature-flags.service';

/**
 * Granular authorization (DMTE-84, Tarefa 2), the sole action guard on every
 * controller. With rbac-permission-only OFF: ADMIN keeps a full bypass so a
 * misconfigured PermissionGroup can never lock an ADMIN out. With the flag ON
 * (Lote 3b, issue 553): the bypass is removed and ADMIN goes through
 * hasPermission like any other role. TenantHelper/Role still decide tenant
 * *visibility*; this guard only decides *action* authorization.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionsService: PermissionsService,
    private readonly featureFlags: FeatureFlagsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      return false;
    }

    // Lote 3b (issue 553): bypass só existe enquanto a flag estiver desligada.
    if (user.role === Role.ADMIN && !this.featureFlags.isRbacPermissionOnly()) {
      return true;
    }

    return this.permissionsService.hasPermission(
      user.id,
      ...requiredPermissions,
    );
  }
}
