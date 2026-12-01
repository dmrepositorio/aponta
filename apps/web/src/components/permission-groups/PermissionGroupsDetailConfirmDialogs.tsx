import { EzDialog } from '../ds';
import type {
  PermissionGroupDetail,
  useDeletePermissionGroup,
} from '../../hooks/usePermissionGroups';
import type { DetailTab, PendingRemoval } from './permissionGroupsCommon';

// Diálogos de confirmação do detalhe: remover vínculo, excluir grupo e descartar a aba. O que
// cada um confirma fica no detalhe; aqui só chegam o estado e as ações (issue 651).
export function PermissionGroupsDetailConfirmDialogs({
  group,
  pendingRemoval,
  setPendingRemoval,
  removalPending,
  confirmRemoval,
  confirmingDelete,
  setConfirmingDelete,
  affectedText,
  deleteMutation,
  confirmDelete,
  pendingTab,
  setPendingTab,
  confirmTabChange,
}: {
  group: PermissionGroupDetail;
  pendingRemoval: PendingRemoval | null;
  setPendingRemoval: (removal: PendingRemoval | null) => void;
  removalPending: boolean;
  confirmRemoval: () => void;
  confirmingDelete: boolean;
  setConfirmingDelete: (open: boolean) => void;
  affectedText: string;
  deleteMutation: ReturnType<typeof useDeletePermissionGroup>;
  confirmDelete: () => void;
  pendingTab: DetailTab | null;
  setPendingTab: (tab: DetailTab | null) => void;
  confirmTabChange: () => void;
}) {
  return (
    <>
      <EzDialog
        open={pendingRemoval !== null}
        variant="danger"
        title={
          pendingRemoval?.kind === 'user'
            ? 'Remover usuário do grupo'
            : 'Remover grupo de atendentes'
        }
        message={
          pendingRemoval
            ? `Remover "${pendingRemoval.name}" do grupo "${group.name}"? ` +
              (pendingRemoval.kind === 'user'
                ? 'O usuário perde as permissões concedidas por este grupo, a menos que as receba por outro vínculo.'
                : 'Os membros desse grupo de atendentes perdem as permissões concedidas por este grupo, a menos que as recebam por outro vínculo.')
            : ''
        }
        confirmLabel="Remover"
        confirmLoading={removalPending}
        onConfirm={confirmRemoval}
        onCancel={() => {
          if (!removalPending) setPendingRemoval(null);
        }}
      />

      <EzDialog
        open={confirmingDelete}
        variant="danger"
        title="Excluir grupo"
        message={`O grupo "${group.name}" tem ${affectedText}. Todos perdem as permissões concedidas por ele. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        confirmLoading={deleteMutation.isPending}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleteMutation.isPending) setConfirmingDelete(false);
        }}
      />

      <EzDialog
        open={pendingTab !== null}
        variant="warning"
        title="Descartar alterações?"
        message="As alterações não salvas desta aba serão perdidas."
        onCancel={() => setPendingTab(null)}
        onConfirm={confirmTabChange}
      />
    </>
  );
}
