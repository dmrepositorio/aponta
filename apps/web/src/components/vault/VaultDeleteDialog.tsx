// Confirmação de excluir senha ou remover pasta, com o erro da API dentro dela (issue 664).
import { EzAlert, EzDialog } from '../ds';
import type { DeleteTarget } from './vaultPageCommon';

const passwordCount = (count: number) =>
  count === 0 ? 'nenhuma senha' : count === 1 ? '1 senha' : `${count} senhas`;

export function VaultDeleteDialog({
  deleteTarget,
  deleting,
  confirmDelete,
  cancelDelete,
  deleteError,
}: {
  deleteTarget: DeleteTarget | null;
  deleting: boolean;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;
  deleteError: string | null;
}) {
  return (
    <EzDialog
      open={deleteTarget !== null}
      variant="danger"
      title={
        deleteTarget?.kind === 'folder' ? 'Remover pasta' : 'Excluir senha'
      }
      message={
        deleteTarget?.kind === 'folder'
          ? `Remover a pasta "${deleteTarget.folder.name}"? Ela contém ${passwordCount(deleteTarget.folder.credentialCount)}.`
          : deleteTarget
            ? `Excluir a senha "${deleteTarget.credential.name}" definitivamente? Esta ação não pode ser desfeita.`
            : ''
      }
      confirmLabel={
        deleting
          ? 'Excluindo…'
          : deleteTarget?.kind === 'folder'
            ? 'Remover'
            : 'Excluir'
      }
      confirmLoading={deleting}
      onConfirm={() => void confirmDelete()}
      onCancel={cancelDelete}
    >
      {deleteError && (
        <EzAlert variant="error" className="mt-3">
          {deleteError}
        </EzAlert>
      )}
    </EzDialog>
  );
}
