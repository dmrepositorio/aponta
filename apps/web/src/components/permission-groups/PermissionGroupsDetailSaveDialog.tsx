import { EzDialog } from '../ds';
import type {
  PermissionGroupDetail,
  useUpdatePermissionGroupPermissions,
} from '../../hooks/usePermissionGroups';

// Diálogo "Salvar permissões" do detalhe, com o resumo do que entra e sai e de quem é afetado.
// A seleção, as contas e o `confirmSave` ficam no detalhe (issue 651).
export function PermissionGroupsDetailSaveDialog({
  confirmingSave,
  group,
  updatePermissionsMutation,
  confirmSave,
  setConfirmingSave,
  addedKeys,
  removedKeys,
  labelOf,
  affectedText,
  technicalGroupCount,
}: {
  confirmingSave: boolean;
  group: PermissionGroupDetail;
  updatePermissionsMutation: ReturnType<
    typeof useUpdatePermissionGroupPermissions
  >;
  confirmSave: () => void;
  setConfirmingSave: (open: boolean) => void;
  addedKeys: string[];
  removedKeys: string[];
  labelOf: (key: string) => string;
  affectedText: string;
  technicalGroupCount: number;
}) {
  return (
    <EzDialog
      open={confirmingSave}
      variant="warning"
      title="Salvar permissões"
      message={`A nova seleção passa a valer para todos os membros do grupo "${group.name}".`}
      confirmLoading={updatePermissionsMutation.isPending}
      onConfirm={confirmSave}
      onCancel={() => {
        if (!updatePermissionsMutation.isPending) setConfirmingSave(false);
      }}
    >
      <div className="mt-3 space-y-2">
        <p className="font-semibold text-gray-900">
          +{addedKeys.length} / -{removedKeys.length} permissões
        </p>
        {addedKeys.length > 0 && (
          <div>
            <p className="text-[12px] font-semibold text-gray-600">
              Adicionadas
            </p>
            <ul className="list-disc pl-5">
              {addedKeys.map((key) => (
                <li key={key}>{labelOf(key)}</li>
              ))}
            </ul>
          </div>
        )}
        {removedKeys.length > 0 && (
          <div>
            <p className="text-[12px] font-semibold text-gray-600">Removidas</p>
            <ul className="list-disc pl-5">
              {removedKeys.map((key) => (
                <li key={key}>{labelOf(key)}</li>
              ))}
            </ul>
          </div>
        )}
        <p>Afeta {affectedText}.</p>
        {technicalGroupCount > 0 && (
          <p className="text-[12px] text-gray-600">
            Os membros dos grupos de atendentes vinculados também são afetados e
            não entram na contagem de usuários.
          </p>
        )}
      </div>
    </EzDialog>
  );
}
