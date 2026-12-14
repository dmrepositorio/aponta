import type { ReactNode } from 'react';
import { useEffectivePermissions } from '../hooks/usePermissions';
import {
  EzButton,
  EzEmptyCard,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
} from './ds';

export interface RequireAnyPermissionProps {
  /** Acesso garantido se o usuário tiver QUALQUER uma destas permissões (lógica OR). */
  permissions: string[];
  /** Título da página, usado no cabeçalho dos estados de guarda. */
  title: string;
  children: ReactNode;
}

/**
 * Guarda de rota por permissão com lógica OR (#555 Lote 4b): a página monta
 * só se o usuário tiver ao menos uma das permissões listadas.
 * Mesmo comportamento de flag que RequirePermission: com rbac-permission-only
 * ligado, sem bypass de ADMIN; desligado, ADMIN passa mesmo sem a chave.
 */
export function RequireAnyPermission({
  permissions,
  title,
  children,
}: RequireAnyPermissionProps) {
  const { data: perms, isError, refetch } = useEffectivePermissions();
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
  if (!perms) {
    return (
      <EzPageLayout header={<EzPageHeader title={title} />}>
        <div className="p-8">
          <EzSpinner label="Carregando permissões…" />
        </div>
      </EzPageLayout>
    );
  }
  const hasAny = permissions.some((p) => perms.permissions.includes(p));
  // Lote 4b (#555): com flag ligada, só permissão; desligada, bypass de ADMIN preservado.
  const hasAccess = perms.isRbacPermissionOnly
    ? hasAny
    : perms.isAdmin || hasAny;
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

export default RequireAnyPermission;
