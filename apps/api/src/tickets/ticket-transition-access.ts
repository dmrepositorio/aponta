import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';

/**
 * Lote 2f do tracker #523 (#550): quem reabre chamado fechado (CLOSED -> OPEN).
 * Flag `rbac-permission-only` desligada: por perfil (comportamento de hoje).
 * Ligada: so por permissao REVIEW_REOPEN_CLOSED_TICKETS, sem olhar `User.role`.
 *
 * Lote 2j (#592): liberar PENDING_APPROVAL e `allowedStatuses` do findOne entram aqui (chaves do lote 1i).
 */
@Injectable()
export class TicketTransitionAccess {
  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly permissions: PermissionsService,
  ) {}

  async canReopenClosed(user: CurrentUserPayload): Promise<boolean> {
    if (!this.flags.isRbacPermissionOnly()) return user.role === Role.ADMIN;
    return this.permissions.hasPermission(
      user.id,
      'REVIEW_REOPEN_CLOSED_TICKETS',
    );
  }

  /**
   * Lote 2j (#592): liberar chamado de PENDING_APPROVAL. Desligada: ADMIN, AGENT_MASTER e CLIENT_MASTER.
   * Ligada: so RELEASE_PENDING_APPROVAL_TICKETS.
   */
  async canReleasePendingApproval(user: CurrentUserPayload): Promise<boolean> {
    if (!this.flags.isRbacPermissionOnly()) {
      return (
        user.role === Role.ADMIN ||
        user.role === Role.AGENT_MASTER ||
        user.role === Role.CLIENT_MASTER
      );
    }
    return this.permissions.hasPermission(
      user.id,
      'RELEASE_PENDING_APPROVAL_TICKETS',
    );
  }

  /**
   * Lote 2j (#592): receber `allowedStatuses` no findOne. Desligada: todos menos o CLIENT.
   * Ligada: so VIEW_ALLOWED_STATUSES.
   */
  async canViewAllowedStatuses(user: CurrentUserPayload): Promise<boolean> {
    if (!this.flags.isRbacPermissionOnly()) return user.role !== Role.CLIENT;
    return this.permissions.hasPermission(user.id, 'VIEW_ALLOWED_STATUSES');
  }
}
