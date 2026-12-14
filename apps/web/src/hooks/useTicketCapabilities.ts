import { useEffectivePermissions } from './usePermissions';

export interface TicketCapabilities {
  /**
   * Pode ver o tipo de valorização no formulário de apontamento.
   * Flag OFF: bypass de ADMIN ou LAUNCH_WORKLOG_GUARANTEE no grupo.
   * Flag ON (#554): apenas LAUNCH_WORKLOG_GUARANTEE decide.
   */
  canSeeValuation: boolean;
  /**
   * Pode lançar apontamento em nome de outro técnico (seletor de autor).
   * Flag OFF: bypass de ADMIN ou LAUNCH_WORKLOG_ON_BEHALF no grupo.
   * Flag ON (#554): apenas LAUNCH_WORKLOG_ON_BEHALF decide.
   */
  canLaunchOnBehalf: boolean;
}

export function useTicketCapabilities(): TicketCapabilities {
  const { data: perms } = useEffectivePermissions();
  if (!perms) {
    return { canSeeValuation: false, canLaunchOnBehalf: false };
  }

  const adminBypass = !perms.isRbacPermissionOnly && perms.isAdmin;

  return {
    canSeeValuation:
      adminBypass || perms.permissions.includes('LAUNCH_WORKLOG_GUARANTEE'),
    canLaunchOnBehalf:
      adminBypass || perms.permissions.includes('LAUNCH_WORKLOG_ON_BEHALF'),
  };
}
