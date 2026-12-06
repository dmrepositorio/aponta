// Diálogos da tela de Mesas: descartar alteração não salva e confirmar a exclusão em lote (issue 666).
import type { Dispatch, SetStateAction } from 'react';
import { EzDialog } from '../ds';
import type { ServiceDesk } from './serviceDesksPageCommon';

export function ServiceDesksPageDialogs({
  discardAction,
  setDiscardAction,
  deleteTargets,
  setDeleteTargets,
  deleteRunning,
  confirmDelete,
}: {
  discardAction: (() => void) | null;
  setDiscardAction: Dispatch<SetStateAction<(() => void) | null>>;
  deleteTargets: ServiceDesk[] | null;
  setDeleteTargets: Dispatch<SetStateAction<ServiceDesk[] | null>>;
  deleteRunning: boolean;
  confirmDelete: () => Promise<void>;
}) {
  return (
    <>
      <EzDialog
        open={discardAction !== null}
        variant="warning"
        title="Descartar alterações?"
        message="As alterações não salvas desta aba serão perdidas."
        onCancel={() => setDiscardAction(null)}
        onConfirm={() => {
          const action = discardAction;
          setDiscardAction(null);
          action?.();
        }}
      />

      {deleteTargets && (
        <EzDialog
          open
          variant="danger"
          title={
            deleteTargets.length === 1
              ? 'Excluir mesa'
              : `Excluir ${deleteTargets.length} mesas`
          }
          message="Esta ação não pode ser desfeita."
          confirmLabel="Confirmar"
          confirmLoading={deleteRunning}
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            if (!deleteRunning) setDeleteTargets(null);
          }}
        >
          <ul className="mt-3 max-h-[50vh] list-disc space-y-1 overflow-y-auto pl-5">
            {deleteTargets.map((desk) => (
              <li key={desk.id}>{desk.name}</li>
            ))}
          </ul>
        </EzDialog>
      )}
    </>
  );
}
