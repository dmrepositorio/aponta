import { useAuthStore } from '../stores/authStore';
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
  /**
   * Pode marcar comentário como nota interna.
   * Flag OFF: role AGENT/AGENT_MASTER/ADMIN.
   * Flag ON (#557): POST_INTERNAL_NOTES.
   */
  canPostInternalNotes: boolean;
  /**
   * Pode ver o seletor de responsável e consultar a lista de agentes.
   * Flag OFF: role AGENT/AGENT_MASTER/ADMIN.
   * Flag ON (#557): ASSIGN_TICKETS.
   */
  canAssignTickets: boolean;
  /**
   * Pode liberar ticket em Aguardando Aprovação.
   * Flag OFF: role ADMIN/AGENT_MASTER/CLIENT_MASTER.
   * Flag ON (#557): RELEASE_PENDING_APPROVAL_TICKETS.
   */
  canReleaseTickets: boolean;
  /**
   * Pode remover anexos de outros usuários.
   * Flag OFF: role AGENT/AGENT_MASTER/ADMIN.
   * Flag ON (#557): REMOVE_TICKET_ATTACHMENTS.
   */
  canRemoveOthersAttachments: boolean;
  /**
   * Usuário está no portal do cliente (CLIENT ou CLIENT_MASTER).
   * Flag OFF: role === 'CLIENT' (strict, não inclui CLIENT_MASTER).
   * Flag ON (#557): ACCESS_CLIENT_PORTAL.
   */
  isClientUser: boolean;
  /**
   * Usuário acessa pelo portal do cliente (CLIENT ou CLIENT_MASTER).
   * Flag OFF: role === 'CLIENT' || role === 'CLIENT_MASTER'.
   * Flag ON (#557): ACCESS_CLIENT_PORTAL.
   */
  isClientPortalUser: boolean;
}

export function useTicketCapabilities(): TicketCapabilities {
  const role = useAuthStore((state) => state.user?.role);
  const { data: perms } = useEffectivePermissions();

  if (!perms) {
    // Enquanto /auth/me carrega: retorna false para evitar flash de UI privilegiada
    // antes de conhecer a flag rbac-permission-only (#557).
    return {
      canSeeValuation: false,
      canLaunchOnBehalf: false,
      canPostInternalNotes: false,
      canAssignTickets: false,
      canReleaseTickets: false,
      canRemoveOthersAttachments: false,
      isClientUser: false,
      isClientPortalUser: false,
    };
  }

  const adminBypass = !perms.isRbacPermissionOnly && perms.isAdmin;
  const flagOn = perms.isRbacPermissionOnly;
  const r = role ?? '';
  const hasPerm = (key: string) => perms.permissions.includes(key);

  return {
    canSeeValuation: adminBypass || hasPerm('LAUNCH_WORKLOG_GUARANTEE'),
    canLaunchOnBehalf: adminBypass || hasPerm('LAUNCH_WORKLOG_ON_BEHALF'),
    canPostInternalNotes: flagOn
      ? hasPerm('POST_INTERNAL_NOTES')
      : adminBypass || ['AGENT', 'AGENT_MASTER', 'ADMIN'].includes(r),
    canAssignTickets: flagOn
      ? hasPerm('ASSIGN_TICKETS')
      : adminBypass || ['AGENT', 'AGENT_MASTER', 'ADMIN'].includes(r),
    canReleaseTickets: flagOn
      ? hasPerm('RELEASE_PENDING_APPROVAL_TICKETS')
      : ['ADMIN', 'AGENT_MASTER', 'CLIENT_MASTER'].includes(r),
    canRemoveOthersAttachments: flagOn
      ? hasPerm('REMOVE_TICKET_ATTACHMENTS')
      : adminBypass || ['AGENT', 'AGENT_MASTER', 'ADMIN'].includes(r),
    isClientUser: flagOn ? hasPerm('ACCESS_CLIENT_PORTAL') : r === 'CLIENT',
    isClientPortalUser: flagOn
      ? hasPerm('ACCESS_CLIENT_PORTAL')
      : r === 'CLIENT' || r === 'CLIENT_MASTER',
  };
}
