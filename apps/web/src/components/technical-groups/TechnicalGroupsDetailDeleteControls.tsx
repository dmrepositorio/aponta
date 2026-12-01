import type { Dispatch, SetStateAction } from 'react';
import { Trash2 } from 'lucide-react';
import { EzButton, EzDialog } from '../ds';
import type {
  TechnicalGroupDetail,
  useDeleteTechnicalGroup,
} from '../../hooks/useTechnicalGroups';
import { plural } from './technicalGroupsCommon';

// Botão Excluir grupo e o diálogo de confirmação (issue 643). A confirmação aberta e a
// exclusão ficam no detalhe, porque o erro da exclusão fecha o diálogo e vai para o alerta
// da seção, que é do detalhe.
export function TechnicalGroupsDetailDeleteControls({
  group,
  confirmingDelete,
  setConfirmingDelete,
  deleteMutation,
  confirmDelete,
}: {
  group: TechnicalGroupDetail;
  confirmingDelete: boolean;
  setConfirmingDelete: Dispatch<SetStateAction<boolean>>;
  deleteMutation: ReturnType<typeof useDeleteTechnicalGroup>;
  confirmDelete: () => void;
}) {
  const memberCount = group.members.length;
  const organizationCount = group.organizationLinks.length;
  const serviceDeskCount = group.serviceDeskLinks.length;
  const deleteMessage =
    `O grupo "${group.name}" tem ${plural(memberCount, 'membro', 'membros')}, ` +
    `${plural(organizationCount, 'cliente vinculado', 'clientes vinculados')} e ` +
    `${plural(serviceDeskCount, 'mesa vinculada', 'mesas vinculadas')}. ` +
    'Os membros ficam sem grupo e os vínculos são removidos. Esta ação não pode ser desfeita.';

  return (
    <>
      <div className="flex items-center justify-end gap-3">
        <EzButton
          variant="danger"
          size="small"
          leftIcon={Trash2}
          onClick={() => setConfirmingDelete(true)}
        >
          Excluir grupo
        </EzButton>
      </div>

      <EzDialog
        open={confirmingDelete}
        variant="danger"
        title="Excluir grupo"
        message={deleteMessage}
        confirmLabel="Excluir"
        confirmLoading={deleteMutation.isPending}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleteMutation.isPending) setConfirmingDelete(false);
        }}
      />
    </>
  );
}
