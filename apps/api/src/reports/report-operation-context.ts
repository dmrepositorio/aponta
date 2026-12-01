import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { TenantHelper } from '../core/security/tenant.helper';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { ScopeAccess } from '../core/security/scope-access';

/**
 * O que as operações de relatório recebem do `ReportsService` (#627): as mesmas dependências
 * injetadas no construtor, para as regras saírem da classe sem mudar quem as monta.
 */
export type ReportOperationContext = {
  prisma: PrismaService;
  permissions: PermissionsService;
  flags: FeatureFlagsService;
  scope?: ScopeAccess;
};

/** Escopo de chamados: pelo ScopeAccess (flag ligada = permissoes) ou, sem ele, pelo perfil. */
export function reportTicketWhere(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
) {
  return ctx.scope
    ? ctx.scope.ticketWhere(user)
    : TenantHelper.getTicketWhere(user);
}
