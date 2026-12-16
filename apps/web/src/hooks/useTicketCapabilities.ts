import { useAuthStore } from '../stores/authStore';
import { useEffectivePermissions } from './usePermissions';

export interface TicketCapabilities {
  /**
   * Pode ver o tipo de valorização no formulário de apontamento.
   * Flag OFF: bypass de ADMIN ou LAUNCH_WORKLOG_GUARANTEE no grupo.
   * Flag ON (issue 554): apenas LAUNCH_WORKLOG_GUARANTEE decide.
   */
  canSeeValuation: boolean;
  /**
   * Pode lançar apontamento em nome de outro técnico (seletor de autor).
   * Flag OFF: bypass de ADMIN ou LAUNCH_WORKLOG_ON_BEHALF no grupo.
   * Flag ON (issue 554): apenas LAUNCH_WORKLOG_ON_BEHALF decide.
   */
  canLaunchOnBehalf: boolean;
  /**
   * Pode marcar comentário como nota interna.
   * Flag OFF: role AGENT/AGENT_MASTER/ADMIN.
   * Flag ON (issue 557): POST_INTERNAL_NOTES.
   */
  canPostInternalNotes: boolean;
  /**
   * Pode ver o seletor de responsável e consultar a lista de agentes.
   * Flag OFF: role AGENT/AGENT_MASTER/ADMIN.
   * Flag ON (issue 557): ASSIGN_TICKETS.
   */
  canAssignTickets: boolean;
  /**
   * Pode liberar ticket em Aguardando Aprovação.
   * Flag OFF: role ADMIN/AGENT_MASTER/CLIENT_MASTER.
   * Flag ON (issue 557): RELEASE_PENDING_APPROVAL_TICKETS.
   */
  canReleaseTickets: boolean;
  /**
   * Pode remover anexos de outros usuários.
   * Flag OFF: role AGENT/AGENT_MASTER/ADMIN.
   * Flag ON (issue 557): REMOVE_TICKET_ATTACHMENTS.
   */
  canRemoveOthersAttachments: boolean;
  /**
   * Usuário está no portal do cliente (CLIENT ou CLIENT_MASTER).
   * Flag OFF: role === 'CLIENT' (strict, não inclui CLIENT_MASTER).
   * Flag ON (issue 557): ACCESS_CLIENT_PORTAL.
   */
  isClientUser: boolean;
  /**
   * Usuário acessa pelo portal do cliente (CLIENT ou CLIENT_MASTER).
   * Flag OFF: role === 'CLIENT' || role === 'CLIENT_MASTER'.
   * Flag ON (issue 558): ACCESS_CLIENT_PORTAL.
   * Usado para ocultar listas de diretórios (organizations, agents).
   */
  isClientPortalUser: boolean;
}

/**
 * @param roleHint - Usado como fallback quando authStore não tem usuário
 *   (ex.: testes unitários de componentes que passam `role` como prop).
 *   authStore tem precedência quando há sessão ativa.
 */
export function useTicketCapabilities(roleHint?: string): TicketCapabilities {
  const authRole = useAuthStore((state) => state.user?.role);
  // authStore toma precedência; roleHint garante retrocompat com testes isolados (issue 557).
  const role = authRole ?? roleHint;
  const { data: perms } = useEffectivePermissions();

  if (!perms) {
    const r = role ?? '';
    return {
      canSeeValuation: false,
      canLaunchOnBehalf: false,
      // ADMIN excluído do estado de loading: com flag ON, ADMIN pode não ter POST_INTERNAL_NOTES (issue 557 CF-RBAC-01).
      canPostInternalNotes: ['AGENT', 'AGENT_MASTER'].includes(r),
      canAssignTickets: ['AGENT', 'AGENT_MASTER', 'ADMIN'].includes(r),
      canReleaseTickets: ['ADMIN', 'AGENT_MASTER', 'CLIENT_MASTER'].includes(r),
      // ADMIN excluído: com flag ON, ADMIN pode não ter REMOVE_TICKET_ATTACHMENTS (issue 557 ATT-RBAC-01).
      canRemoveOthersAttachments: ['AGENT', 'AGENT_MASTER'].includes(r),
      isClientUser: r === 'CLIENT',
      isClientPortalUser: r === 'CLIENT' || r === 'CLIENT_MASTER',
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
