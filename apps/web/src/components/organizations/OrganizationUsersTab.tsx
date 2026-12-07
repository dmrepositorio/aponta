import { EzButton, EzSpinner, EzTag, EzTextInput } from '../ds';
import type {
  OrganizationDetail,
  Organization,
  OrganizationUser,
  PendingConfirm,
  OrganizationMutation,
} from './organizationsPageTypes';

interface OrganizationUsersTabProps {
  orgDetail: OrganizationDetail;
  detailOrgId: string;
  orgs: Organization[] | undefined;
  clientUsers: OrganizationUser[];
  isLoadingUsers: boolean;
  userSearch: string;
  setUserSearch: (search: string) => void;
  attachUserMutation: OrganizationMutation<{
    userId: string;
    orgId: string | null;
  }>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
}

export function OrganizationUsersTab({
  orgDetail,
  detailOrgId,
  orgs,
  clientUsers,
  isLoadingUsers,
  userSearch,
  setUserSearch,
  attachUserMutation,
  setPendingConfirm,
}: OrganizationUsersTabProps) {
  return (
    <div className="space-y-4">
      <h4 className="text-sm font-semibold text-gray-900">
        Usuários vinculados
      </h4>
      <EzTextInput
        id="org-users-search"
        label="Buscar usuário"
        placeholder="Nome ou e-mail"
        value={userSearch}
        onChange={(e) => setUserSearch(e.target.value)}
      />
      {isLoadingUsers ? (
        <EzSpinner label="Carregando usuários…" />
      ) : (
        <div className="max-h-72 overflow-y-auto space-y-2 border border-gray-200 rounded-[12px] p-3">
          {clientUsers.map((u) => {
            const isPinned = u.organizationId === detailOrgId;
            const otherOrgId = isPinned ? null : u.organizationId;
            const otherOrgName = otherOrgId
              ? (orgs?.find((o) => o.id === otherOrgId)?.name ??
                'outro cliente')
              : null;
            return (
              <div
                key={u.id}
                className="flex justify-between items-center text-sm p-1 hover:bg-gray-90 rounded-[8px]"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    <span className="text-gray-900">{u.name}</span>{' '}
                    <span className="text-gray-500">({u.email})</span>
                  </span>
                  {otherOrgName && (
                    <EzTag
                      variant="gray"
                      label={'Cliente atual: ' + otherOrgName}
                    />
                  )}
                </div>
                <EzButton
                  variant="tertiary"
                  size="x-small"
                  disabled={attachUserMutation.isPending}
                  onClick={() => {
                    if (isPinned) {
                      attachUserMutation.mutate({
                        userId: u.id,
                        orgId: null,
                      });
                      return;
                    }
                    if (!otherOrgName) {
                      attachUserMutation.mutate({
                        userId: u.id,
                        orgId: detailOrgId,
                      });
                      return;
                    }
                    // ORG-08 (#470): reatribuir quem já pertence a outro cliente exige confirmação.
                    setPendingConfirm({
                      title: `Mover de ${otherOrgName} para ${orgDetail.name}?`,
                      message: `${u.name} deixará de pertencer a ${otherOrgName} e passará a pertencer a ${orgDetail.name}.`,
                      variant: 'warning',
                      onConfirm: () =>
                        attachUserMutation.mutate({
                          userId: u.id,
                          orgId: detailOrgId,
                        }),
                    });
                  }}
                  className={
                    isPinned
                      ? 'text-red-600 hover:text-red-700'
                      : 'text-green-600 hover:text-green-700'
                  }
                >
                  {isPinned ? 'Remover' : 'Adicionar'}
                </EzButton>
              </div>
            );
          })}
          {clientUsers.length === 0 && (
            <p className="text-sm text-gray-600">Nenhum usuário encontrado.</p>
          )}
        </div>
      )}
    </div>
  );
}
