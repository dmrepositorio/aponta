import { EzButton, EzTextArea, EzTextInput } from '../ds';
import type { useUpdatePermissionGroup } from '../../hooks/usePermissionGroups';
import type { PermissionGroupsInfoDraft } from './permissionGroupsCommon';

// Aba Informações do detalhe. O rascunho e a mutação ficam no detalhe, porque a troca de aba
// e o aviso de alterações não salvas da página dependem deles (issue 651).
export function PermissionGroupsDetailInfoTab({
  infoDraft,
  setInfoEdits,
  infoDirty,
  updateMutation,
}: {
  infoDraft: PermissionGroupsInfoDraft;
  setInfoEdits: (edits: PermissionGroupsInfoDraft) => void;
  infoDirty: boolean;
  updateMutation: ReturnType<typeof useUpdatePermissionGroup>;
}) {
  return (
    <div className="space-y-4">
      <EzTextInput
        id="pg-detail-name"
        label="Nome"
        value={infoDraft.name}
        onChange={(e) => setInfoEdits({ ...infoDraft, name: e.target.value })}
      />
      <EzTextArea
        id="pg-detail-description"
        label="Descrição"
        value={infoDraft.description}
        onChange={(e) =>
          setInfoEdits({ ...infoDraft, description: e.target.value })
        }
      />
      <div className="flex items-center justify-end gap-3">
        {infoDirty && (
          <span className="text-[12px] font-medium text-gray-600">
            Alterações não salvas
          </span>
        )}
        <EzButton
          size="small"
          disabled={updateMutation.isPending}
          onClick={() => updateMutation.mutate(infoDraft)}
        >
          Salvar
        </EzButton>
      </div>
    </div>
  );
}
