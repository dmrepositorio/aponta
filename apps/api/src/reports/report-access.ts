import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { ReportOperationContext } from './report-operation-context';

// Quem pode ver o quê nos relatórios, por perfil (flag desligada) ou por permissão (ligada).
// #627: saiu do ReportsService sem mudar o texto; carga, faturamento e dashboard usam.

/**
 * Quem fica restrito ao próprio relatório de carga. Desligada a flag, só o perfil AGENT.
 * Ligada, quem vê relatórios de atendentes mas não tem VIEW_USERS_IN_AGENT_REPORTS
 * (grupo "Atendente"); quem nem vê relatórios de atendentes não é restrito, como hoje.
 * Pergunta aberta ao dono: preservar que o gerente de atendimento não é restrito (#544).
 */
export async function isOwnWorkloadOnly(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
): Promise<boolean> {
  if (!ctx.flags.isRbacPermissionOnly()) return user.role === Role.AGENT;
  const granted = await ctx.permissions.getEffectivePermissions(user.id);
  return (
    granted.has('VIEW_AGENT_REPORTS') &&
    !granted.has('VIEW_USERS_IN_AGENT_REPORTS')
  );
}

/**
 * Autoriza o faturamento e diz se as linhas ficam restritas à organização do usuário.
 * Desligada a flag: ADMIN ou CLIENT_MASTER com organização; só o CLIENT_MASTER é restrito.
 * Ligada: exige o extrato de consumo; sem VIEW_ADMIN_REPORTS o relatório é da organização
 * do usuário e, sem organização, é negado (falha fechada).
 */
export async function resolveBillingScope(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
): Promise<boolean> {
  const denied = () =>
    new ForbiddenException('Restrito a visualização de faturamento');
  if (!ctx.flags.isRbacPermissionOnly()) {
    if (
      !([Role.ADMIN, Role.CLIENT_MASTER] as Role[]).includes(user.role) ||
      (user.role === Role.CLIENT_MASTER && !user.organizationId)
    ) {
      throw denied();
    }
    return user.role === Role.CLIENT_MASTER;
  }
  const granted = await ctx.permissions.getEffectivePermissions(user.id);
  if (!granted.has('VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT')) throw denied();
  const organizationScoped = !granted.has('VIEW_ADMIN_REPORTS');
  if (organizationScoped && !user.organizationId) throw denied();
  return organizationScoped;
}

/** Lista de agentes do dashboard: por perfil (flag desligada) ou por quem lança apontamento (ligada). */
export function agentsListWhere(ctx: ReportOperationContext) {
  if (!ctx.flags.isRbacPermissionOnly())
    return { role: { in: [Role.AGENT, Role.AGENT_MASTER, Role.ADMIN] } };
  const group = {
    permissionGroup: { permissions: { has: 'CREATE_EDIT_WORKLOGS' } },
  };
  return {
    OR: [
      { permissionGroupLinks: { some: group } },
      { technicalGroup: { permissionGroupLinks: { some: group } } },
    ],
  };
}
