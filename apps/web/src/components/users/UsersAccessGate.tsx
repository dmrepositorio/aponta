import { ReactNode } from 'react';
import {
  EzButton,
  EzEmptyCard,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
} from '../ds';
import { useEffectivePermissions } from '../../hooks/usePermissions';

/**
 * Guarda de UI da página: sem MANAGE_USERS não monta a lista (nenhum GET /users) e mostra o acesso restrito.
 * Só reflexo da tela; a autorização continua no servidor. Enquanto /auth/me carrega, mostra o carregando
 * em vez de piscar "restrito".
 */
export function UsersAccessGate({ children }: { children: ReactNode }) {
  const { data: perms, isError, refetch } = useEffectivePermissions();
  if (isError) {
    return (
      <EzPageLayout header={<EzPageHeader title="Usuários" />}>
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
      <EzPageLayout header={<EzPageHeader title="Usuários" />}>
        <div className="p-8">
          <EzSpinner label="Carregando permissões…" />
        </div>
      </EzPageLayout>
    );
  }
  // Lote 4a (#554): com flag ligada, só permissão decide; desligada, bypass de ADMIN preservado.
  const hasAccess = perms.isRbacPermissionOnly
    ? perms.permissions.includes('MANAGE_USERS')
    : perms.isAdmin || perms.permissions.includes('MANAGE_USERS');
  if (!hasAccess) {
    return (
      <EzPageLayout header={<EzPageHeader title="Usuários" />}>
        <EzEmptyCard
          title="Acesso restrito"
          description="Você não tem permissão para gerenciar usuários."
        />
      </EzPageLayout>
    );
  }
  return <>{children}</>;
}
