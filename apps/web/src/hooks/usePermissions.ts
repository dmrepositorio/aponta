import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

interface EffectivePermissions {
  /** Nome cadastrado: o JWT só traz o e-mail (#892). */
  name?: string;
  isAdmin: boolean;
  /** Lote 4a (#554): true quando rbac-permission-only está ligado no backend; false = comportamento atual com bypass de ADMIN. */
  isRbacPermissionOnly: boolean;
  permissions: string[];
  /** DMTE-464: sem bypass de ADMIN; só o grupo de permissões decide. */
  canViewTicketValues: boolean;
  /** DMTE-462: sem desvio por role; só o grupo de permissões libera digitar hora inicial e final. */
  canEditWorklogStartTime: boolean;
  /** DMTE-462 T2: só o grupo de permissões libera marcar compromisso que ignora a regra de apontamento. */
  canReleaseWorklogWithoutSchedule: boolean;
  /** DMTE-462 T5: tem ao menos uma das permissões de liberar apontamento (sem desvio por role). */
  canReleaseWorklogs: boolean;
  /** DMTE-560: sem bypass de ADMIN; só o grupo de permissões libera excluir ticket. */
  canDeleteTickets: boolean;
}

interface MeResponse extends EffectivePermissions {
  id: string;
}

/**
 * The JWT only carries `role`, never the granular PermissionGroup keys
 * (DMTE-84, Tarefa 4), so effective permissions come from GET /auth/me
 * instead of being derivable from the token already in authStore.
 */
export function useEffectivePermissions() {
  const token = useAuthStore((state) => state.token);
  return useQuery<EffectivePermissions>({
    queryKey: EFFECTIVE_PERMISSIONS_QUERY_KEY,
    queryFn: async () => {
      const { data: me } = await api.get<MeResponse>('/auth/me');
      return {
        name: me.name,
        isAdmin: me.isAdmin,
        isRbacPermissionOnly: me.isRbacPermissionOnly === true,
        permissions: me.permissions ?? [],
        canViewTicketValues: me.canViewTicketValues === true,
        canEditWorklogStartTime: me.canEditWorklogStartTime === true,
        canReleaseWorklogWithoutSchedule:
          me.canReleaseWorklogWithoutSchedule === true,
        canReleaseWorklogs: me.canReleaseWorklogs === true,
        canDeleteTickets: me.canDeleteTickets === true,
      };
    },
    enabled: !!token,
  });
}

/** Chave do /auth/me em cache; quem altera o próprio cadastro a invalida (#896). */
export const EFFECTIVE_PERMISSIONS_QUERY_KEY = [
  'auth',
  'me',
  'permissions',
] as const;

export function useHasPermission(key: string): boolean {
  const { data: perms } = useEffectivePermissions();
  if (!perms) return false;
  // Lote 4a (#554): com a flag ligada, só a lista de permissões decide; sem bypass de ADMIN.
  if (!perms.isRbacPermissionOnly && perms.isAdmin) return true;
  return perms.permissions.includes(key);
}

export function useCanViewTicketValues(): boolean {
  const { data } = useEffectivePermissions();
  return data?.canViewTicketValues === true;
}

/**
 * shortcut: permissivo enquanto /auth/me carrega, para o botão não piscar desativado; o servidor é quem bloqueia.
 */
export function useCanEditWorklogStartTime(): boolean {
  const { data } = useEffectivePermissions();
  return data ? data.canEditWorklogStartTime : true;
}

export function useCanReleaseWorklogWithoutSchedule(): boolean {
  const { data } = useEffectivePermissions();
  return data?.canReleaseWorklogWithoutSchedule === true;
}

/** DMTE-462 T5: o item "Liberações" aparece só para quem tem ao menos uma das permissões de liberar. */
export function useCanReleaseWorklogs(): boolean {
  const { data } = useEffectivePermissions();
  return data?.canReleaseWorklogs === true;
}

// Espelha VaultAccess.assertCanViewAudit. No modo legado só ADMIN consulta a trilha.
export function canViewVaultAudit(perms: EffectivePermissions | undefined) {
  if (!perms) return false;
  return perms.isRbacPermissionOnly
    ? perms.permissions.includes('VIEW_PASSWORD_VAULT_AUDIT')
    : perms.isAdmin;
}
