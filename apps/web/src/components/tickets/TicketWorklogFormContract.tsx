// O contrato aplicável do apontamento, com os avisos de elegibilidade (issue 674).
import { EzAlert, EzComboBox } from '../ds';
import type { WorklogFormFields } from './useWorklogFormFields';

export function TicketWorklogFormContract({
  contractId,
  setContractId,
  eligibleContracts,
}: Pick<
  WorklogFormFields,
  'contractId' | 'setContractId' | 'eligibleContracts'
>) {
  return (
    <div className="space-y-2">
      <EzComboBox
        id="worklog-contract"
        label="Contrato aplicável"
        value={contractId}
        onChange={(event) => setContractId(event.target.value)}
        disabled={eligibleContracts.isLoading}
      >
        <option value="">Automático (quando único)</option>
        {contractId &&
          !eligibleContracts.data?.some(
            (contract) => contract.id === contractId,
          ) && (
            <option value={contractId}>
              Contrato selecionado ({contractId}) — verifique a vigência
            </option>
          )}
        {eligibleContracts.data?.map((contract) => (
          <option key={contract.id} value={contract.id}>
            {contract.name || contract.organization?.name || contract.id}
          </option>
        ))}
      </EzComboBox>
      {eligibleContracts.isLoading && (
        <p role="status">Carregando contratos elegíveis...</p>
      )}
      {eligibleContracts.isError && (
        <EzAlert variant="error">
          Não foi possível consultar contratos elegíveis. Tente novamente.
        </EzAlert>
      )}
      {eligibleContracts.data &&
        eligibleContracts.data.length > 1 &&
        !contractId && (
          <EzAlert variant="warning">
            Há mais de um contrato elegível. Selecione o contrato para este
            apontamento.
          </EzAlert>
        )}
      {eligibleContracts.data?.length === 0 && (
        <EzAlert variant="warning">
          Lançamento bloqueado: nenhum contrato elegível. Regularize aprovação,
          vigência, empresa e mesas do contrato.
        </EzAlert>
      )}
    </div>
  );
}
