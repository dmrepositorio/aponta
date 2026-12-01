import type { Dispatch, SetStateAction } from 'react';
import type {
  useContract,
  useContractOrganizations,
  useSaveContract,
} from '../../hooks/useContracts';
import { EzAlert, EzSpinner } from '../ds';
import { ContractDetail, ContractForm } from './ContractViews';
import { extractErrorMessage } from './contractsPageErrors';

// Modo formulário da ContractsPage: carregando, erro, formulário (criar/editar) ou detalhe. Só recebe props:
// o modo, a seleção, o rascunho sujo e as consultas ficam na página, que coordena a troca de registro e o
// descarte (issue 645).
interface ContractsFormPanelProps {
  selectedContractId: string | null;
  detail: ReturnType<typeof useContract>;
  organizations: ReturnType<typeof useContractOrganizations>;
  save: ReturnType<typeof useSaveContract>;
  canManage: boolean;
  creating: boolean;
  editing: boolean;
  showFinancial: boolean;
  setFormDirty: Dispatch<SetStateAction<boolean>>;
  confirmFormExit: (leave: () => void) => void;
  backToList: () => void;
  saved: () => void;
}

export function ContractsFormPanel({
  selectedContractId,
  detail,
  organizations,
  save,
  canManage,
  creating,
  editing,
  showFinancial,
  setFormDirty,
  confirmFormExit,
  backToList,
  saved,
}: ContractsFormPanelProps) {
  return (
    <div className="p-4 md:p-6 space-y-6">
      {selectedContractId && detail.isLoading && (
        <EzSpinner label="Carregando contrato..." />
      )}
      {selectedContractId && detail.isError && (
        <EzAlert variant="error">Erro ao carregar o contrato.</EzAlert>
      )}
      {canManage && (creating || (editing && detail.data)) ? (
        <ContractForm
          key={creating ? 'new' : selectedContractId}
          contract={creating ? undefined : detail.data}
          organizations={organizations.data || []}
          organizationsLoading={organizations.isLoading}
          organizationsError={organizations.isError}
          pending={save.isPending}
          error={
            save.isError
              ? extractErrorMessage(
                  save.error,
                  'Não foi possível salvar o contrato. Verifique os dados e tente novamente.',
                )
              : undefined
          }
          onDirtyChange={setFormDirty}
          onCancel={() => confirmFormExit(backToList)}
          onSave={(values) =>
            save.mutate(
              {
                id: creating ? undefined : selectedContractId || undefined,
                values,
              },
              { onSuccess: saved },
            )
          }
        />
      ) : (
        detail.data && (
          <ContractDetail
            contract={detail.data}
            showFinancial={showFinancial}
          />
        )
      )}
    </div>
  );
}
