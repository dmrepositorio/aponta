import type { ReactNode } from 'react';
import {
  canViewVaultAudit,
  useEffectivePermissions,
} from '../hooks/usePermissions';
import {
  EzButton,
  EzEmptyCard,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
} from './ds';

export interface RequirePermissionProps {
  /** Chave da permissão granular (a mesma que o backend exige na rota). */
  permission: string;
  /** Título da página, usado no cabeçalho dos estados de guarda. */
  title: string;
  children: ReactNode;
}

/**
 * Guarda de rota por permissão (F3-22 SET-01): sem a permissão (ou ADMIN) a página nem monta, então
 * nenhuma consulta dela sai. Só reflexo da tela; a autorização continua no servidor. Enquanto
 * /auth/me carrega mostra o carregando e, se falhar, o erro com nova tentativa, sem piscar "sem acesso".
 */
export function RequirePermission({
  permission,
  title,
  children,
}: RequirePermissionProps) {
  const {
    data: perms,
    isError,
    refetch,
    isFetchedAfterMount,
  } = useEffectivePermissions();
  const audit = permission === 'VIEW_PASSWORD_VAULT_AUDIT';
  if (isError) {
    return (
      <EzPageLayout header={<EzPageHeader title={title} />}>
        <EzEmptyCard
          title="Não foi possível verificar suas permissões."
          action={
            <EzButton
              variant="secondary"
              size="small"
              label="Tentar de novo"
              onClick={() => void refetch()}
            />
          }
        />
      </EzPageLayout>
    );
  }
  // A auditoria carrega atendentes ao montar. Não iniciar a consulta com uma autorização em cache.
  if (!perms || (audit && !isFetchedAfterMount)) {
    return (
      <EzPageLayout header={<EzPageHeader title={title} />}>
        <div className="p-8">
          <EzSpinner label="Carregando permissões…" />
        </div>
      </EzPageLayout>
    );
  }
  // Lote 4a (#554): com flag ligada, só permissão; desligada, bypass de ADMIN preservado.
  const hasAccess = audit
    ? canViewVaultAudit(perms)
    : perms.isRbacPermissionOnly
      ? perms.permissions.includes(permission)
      : perms.isAdmin || perms.permissions.includes(permission);
  if (!hasAccess) {
    return (
      <EzPageLayout header={<EzPageHeader title={title} />}>
        <EzEmptyCard
          title="Sem acesso a esta área"
          description="Você não tem permissão para abrir esta tela."
        />
      </EzPageLayout>
    );
  }
  return <>{children}</>;
}

export default RequirePermission;
