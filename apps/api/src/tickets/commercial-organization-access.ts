import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { COMMERCIAL_ORGANIZATION_ON_CREATE_FLAG } from '../feature-flags/feature-flags';
import { PermissionsService } from '../permissions/permissions.service';
import { DeskAccess } from '../service-desks/desk-access';
import { CurrentUserPayload } from './decorators/current-user.decorator';

const MANAGE_BILLING_KEY = 'MANAGE_BILLING';

/**
 * Quem pode indicar a empresa comercial ao abrir o chamado (#1051). Atribuir ao cliente errado leva
 * apontamento e entrega técnica para a conta errada, por isso a decisão é da API e vem antes de
 * qualquer consulta à empresa escolhida: quem não pode não descobre nem se ela existe.
 */
@Injectable()
export class CommercialOrganizationAccess {
  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly permissions: PermissionsService,
    private readonly deskAccess: DeskAccess,
  ) {}

  async canChoose(user: CurrentUserPayload): Promise<boolean> {
    if (!this.flags.isEnabled(COMMERCIAL_ORGANIZATION_ON_CREATE_FLAG))
      return false;
    // Vale nos dois modos: nem um grupo com permissão comercial habilita o portal do cliente.
    if (user.role === Role.CLIENT || user.role === Role.CLIENT_MASTER)
      return false;
    const { scope } = await this.deskAccess.resolve(user);
    if (scope !== 'ALL' && scope !== 'ASSIGNED') return false;
    // Com `rbac-permission-only` ligada o ADMIN também precisa da permissão.
    if (!this.flags.isRbacPermissionOnly() && user.role === Role.ADMIN)
      return true;
    return this.permissions.hasPermission(user.id, MANAGE_BILLING_KEY);
  }
}
