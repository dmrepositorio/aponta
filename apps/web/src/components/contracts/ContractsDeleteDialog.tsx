import type { Dispatch, SetStateAction } from 'react';
import type { Contract } from '../../hooks/useContracts';
import { EzDialog } from '../ds';

// Diálogo de exclusão em lote da ContractsPage. Os alvos, as falhas e o estado de execução ficam na página,
// que roda as exclusões e tira da seleção o que foi excluído; o diálogo só mostra e repassa os cliques
// (issue 645).
export interface ContractsDeleteDialogState {
  targets: Contract[];
  failures: { contract: Contract; message: string }[];
  running: boolean;
}

const MAX_LISTED_CONTRACTS = 5;

const contractLabel = (c: Contract) =>
  `${c.name || 'Sem nome'} · ${c.organization?.name ?? '—'}`;

interface ContractsDeleteDialogProps {
  deleteDialog: ContractsDeleteDialogState;
  retrying: boolean;
  confirmDelete: () => Promise<void>;
  setDeleteDialog: Dispatch<SetStateAction<ContractsDeleteDialogState | null>>;
}

export function ContractsDeleteDialog({
  deleteDialog,
  retrying,
  confirmDelete,
  setDeleteDialog,
}: ContractsDeleteDialogProps) {
  return (
    <EzDialog
      open
      variant="danger"
      title={
        deleteDialog.targets.length === 1
          ? 'Excluir contrato'
          : `Excluir ${deleteDialog.targets.length} contratos`
      }
      message={
        retrying
          ? 'Não foi possível excluir:'
          : 'Esta ação não pode ser desfeita.'
      }
      confirmLabel={
        retrying
          ? 'Tentar novamente'
          : deleteDialog.targets.length === 1
            ? 'Excluir'
            : `Excluir ${deleteDialog.targets.length} contratos`
      }
      cancelLabel={retrying ? 'Fechar' : 'Cancelar'}
      confirmDisabled={deleteDialog.running}
      onConfirm={() => void confirmDelete()}
      onCancel={() => {
        if (!deleteDialog.running) setDeleteDialog(null);
      }}
    >
      <ul className="mt-3 space-y-1">
        {(retrying
          ? deleteDialog.failures
          : deleteDialog.targets
              .slice(0, MAX_LISTED_CONTRACTS)
              .map((contract) => ({ contract, message: '' }))
        ).map(({ contract, message }) => (
          <li key={contract.id} className="font-medium text-gray-900">
            {contractLabel(contract)}
            {message && (
              <span className="block font-normal text-red-700">{message}</span>
            )}
          </li>
        ))}
      </ul>
      {!retrying && deleteDialog.targets.length > MAX_LISTED_CONTRACTS && (
        <p className="mt-1">
          e mais {deleteDialog.targets.length - MAX_LISTED_CONTRACTS}
        </p>
      )}
    </EzDialog>
  );
}
