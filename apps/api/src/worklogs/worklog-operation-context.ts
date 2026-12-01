import { Logger } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CommentsService } from '../comments/comments.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { DeskAccess } from '../service-desks/desk-access';
import { TenantHelper } from '../core/security/tenant.helper';
import { TicketsService } from '../tickets/tickets.service';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { ScopeAccess } from '../core/security/scope-access';
import { WorklogApprovalsService } from './worklog-approvals.service';
import { mayWorklog, WorklogCapability } from './worklog-access';

/**
 * O que as operações de apontamento recebem do `WorklogsService` (#623): as mesmas dependências
 * injetadas no construtor, para as regras saírem da classe sem mudar quem as monta.
 */
export type WorklogOperationContext = {
  prisma: PrismaService;
  commentsService: CommentsService;
  ticketsService: TicketsService;
  permissions: PermissionsService;
  flags: FeatureFlagsService;
  approvals: WorklogApprovalsService;
  deskAccess?: DeskAccess;
  scope?: ScopeAccess;
  logger: Logger;
};

export const AUTHOR_SELECT = {
  select: { id: true, name: true, email: true },
} as const;

/** #542: decisão por perfil (flag desligada) ou por permissão (ligada); ver worklog-access.ts. */
export function worklogCan(
  ctx: WorklogOperationContext,
  capability: WorklogCapability,
  user: { id: string; role: Role },
) {
  return mayWorklog(capability, user, {
    permissionOnly: ctx.flags.isRbacPermissionOnly(),
    hasPermission: (userId, key) => ctx.permissions.hasPermission(userId, key),
  });
}

/** Escopo de chamados: pelo ScopeAccess (flag ligada = permissoes) ou, sem ele, pelo perfil. */
export function worklogTicketWhere(
  ctx: WorklogOperationContext,
  user: CurrentUserPayload,
) {
  return ctx.scope
    ? ctx.scope.ticketWhere(user)
    : TenantHelper.getTicketWhere(user);
}
