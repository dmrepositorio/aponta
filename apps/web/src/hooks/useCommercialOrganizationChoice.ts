import { useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useFeatureFlag } from './useFeatureFlag';
import { useEffectivePermissions } from './usePermissions';

/**
 * O campo Cliente da abertura sempre filtra mesas e solicitantes. Para quem tem autorização
 * comercial ele também define a empresa comercial do chamado (issue 1051). A regra espelha
 * commercial-organization-access.ts da API, que é quem decide; aqui ela só escolhe o texto e o envio.
 */
export function useCommercialOrganizationChoice() {
  const enabled = useFeatureFlag('ticket-commercial-organization-on-create');
  const role = useAuthStore((state) => state.user)?.role;
  const { data: perms, isLoading } = useEffectivePermissions();
  // Cliente que a pessoa pediu, depois de uma recusa, para não usar como empresa comercial.
  const [declinedOrganizationId, setDeclinedOrganizationId] = useState('');

  const isExternal = role === 'CLIENT' || role === 'CLIENT_MASTER';
  const mayChoose =
    !!perms &&
    !isExternal &&
    (perms.permissions.includes('MANAGE_BILLING') ||
      (perms.isAdmin && !perms.isRbacPermissionOnly));

  return {
    /** Ainda não dá para saber se a escolha vale; enviar agora a perderia sem aviso. */
    isUndecided: enabled && !isExternal && isLoading,
    /** Empresa comercial a enviar no POST; ausente quando o Cliente só filtra. */
    commercialOrganizationFor: (organizationId?: string) =>
      enabled &&
      mayChoose &&
      organizationId &&
      organizationId !== declinedOrganizationId
        ? organizationId
        : undefined,
    declineOrganization: setDeclinedOrganizationId,
    /** Com a funcionalidade desligada a tela fica como antes, sem explicação extra. */
    hintFor: (organizationId?: string) => {
      if (!enabled || isExternal || !perms) return undefined;
      if (!mayChoose)
        return 'Serve só para filtrar mesas e solicitantes. Não define a empresa comercial.';
      if (!organizationId)
        return 'O cliente escolhido será a empresa comercial do chamado.';
      return organizationId === declinedOrganizationId
        ? 'Este cliente não será a empresa comercial do chamado.'
        : 'Este cliente será a empresa comercial do chamado.';
    },
  };
}
