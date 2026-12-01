import { EzDoubleList } from '../ds';
import type {
  PermissionGroupDetail,
  usePermissionGroupTechnicalGroupMutations,
  usePermissionGroupUserMutations,
} from '../../hooks/usePermissionGroups';
import type {
  PendingRemoval,
  PermissionGroupsRunMutation,
} from './permissionGroupsCommon';
import type { SimpleRef, SimpleUser } from './PermissionGroupsDetailQueries';

// Aba Vínculos do detalhe: usuários e grupos de atendentes vinculados. A busca, o `run` e a
// remoção pendente ficam no detalhe, porque o diálogo de remoção e os avisos são dele (issue 651).
export function PermissionGroupsDetailLinksTab({
  availableUsers,
  userMembers,
  setUserSearch,
  userListStatus,
  run,
  addUser,
  setPendingRemoval,
  availableTechnicalGroups,
  technicalGroupLinks,
  addTechnicalGroup,
}: {
  availableUsers: SimpleUser[];
  userMembers: PermissionGroupDetail['userMembers'];
  setUserSearch: (term: string) => void;
  userListStatus: 'loading' | 'error' | undefined;
  run: PermissionGroupsRunMutation;
  addUser: ReturnType<typeof usePermissionGroupUserMutations>['addUser'];
  setPendingRemoval: (removal: PendingRemoval) => void;
  availableTechnicalGroups: SimpleRef[];
  technicalGroupLinks: PermissionGroupDetail['technicalGroupLinks'];
  addTechnicalGroup: ReturnType<
    typeof usePermissionGroupTechnicalGroupMutations
  >['addTechnicalGroup'];
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-gray-900">
          Usuários vinculados diretamente
        </h3>
        <EzDoubleList
          availableLabel="Usuários disponíveis"
          selectedLabel="Vinculados"
          available={availableUsers.map((u) => ({
            id: u.id,
            label: u.name,
            description: u.email,
          }))}
          selected={userMembers.map((m) => ({
            id: m.user.id,
            label: m.user.name,
            description: m.user.email,
          }))}
          onAvailableSearch={setUserSearch}
          availableStatus={userListStatus}
          onAdd={(item) =>
            void run(addUser, String(item.id), 'Usuário vinculado')
          }
          onRemove={(item) =>
            setPendingRemoval({
              kind: 'user',
              id: String(item.id),
              name: String(item.label),
            })
          }
        />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-gray-900">
          Grupos de atendentes vinculados
        </h3>
        <EzDoubleList
          availableLabel="Grupos disponíveis"
          selectedLabel="Vinculados"
          available={availableTechnicalGroups.map((g) => ({
            id: g.id,
            label: g.name,
          }))}
          selected={technicalGroupLinks.map((l) => ({
            id: l.technicalGroup.id,
            label: l.technicalGroup.name,
          }))}
          onAdd={(item) =>
            void run(
              addTechnicalGroup,
              String(item.id),
              'Grupo de atendentes vinculado',
            )
          }
          onRemove={(item) =>
            setPendingRemoval({
              kind: 'technical',
              id: String(item.id),
              name: String(item.label),
            })
          }
        />
      </div>
    </div>
  );
}
