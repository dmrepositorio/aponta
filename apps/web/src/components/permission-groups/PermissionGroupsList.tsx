import { Plus } from 'lucide-react';
import {
  EzButton,
  EzCardItem,
  EzEmptyCard,
  EzListItem,
  EzSpinner,
} from '../ds';
import type { PermissionGroupListItem } from '../../hooks/usePermissionGroups';

// Lista de grupos da PermissionGroupsPage: botão "Novo grupo", carregando, vazio e as linhas
// (issue 651). O grupo escolhido e o modal de criação são estado da página, porque o
// cabeçalho e o modal também os usam; aqui só chegam por props.
export function PermissionGroupsList({
  groups,
  isLoading,
  setSelectedGroupId,
  setIsCreateOpen,
}: {
  groups: PermissionGroupListItem[] | undefined;
  isLoading: boolean;
  setSelectedGroupId: (groupId: string) => void;
  setIsCreateOpen: (isOpen: boolean) => void;
}) {
  return (
    <EzCardItem flat className="overflow-hidden p-0">
      <div className="flex items-center justify-end gap-3 border-b border-gray-100 px-4 py-3">
        <EzButton
          size="small"
          leftIcon={Plus}
          onClick={() => setIsCreateOpen(true)}
        >
          Novo grupo
        </EzButton>
      </div>

      {isLoading ? (
        <div className="p-8">
          <EzSpinner label="Carregando grupos…" />
        </div>
      ) : !groups || groups.length === 0 ? (
        <EzEmptyCard title="Nenhum grupo de permissões cadastrado." />
      ) : (
        <div className="divide-y divide-gray-100 p-2">
          {groups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setSelectedGroupId(group.id)}
              className="block w-full text-left"
            >
              <EzListItem
                description={group.description ?? undefined}
                className="rounded-[8px]"
              >
                {group.name}
              </EzListItem>
            </button>
          ))}
        </div>
      )}
    </EzCardItem>
  );
}
