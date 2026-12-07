import type {
  Contract,
  ContractInput,
  ContractOrganization,
} from '../../hooks/useContracts';
import { EzAlert, EzButton } from '../ds';
import { ContractFormConditionsSection } from './ContractFormConditionsSection';
import { ContractFormDesksSection } from './ContractFormDesksSection';
import {
  ContractFormIdentificationSection,
  ContractFormStatusSection,
  ContractFormValiditySection,
} from './ContractFormGeneralSections';
import {
  buildContractInput,
  contractFormProblem,
} from './contractFormSubmission';
import { useContractFormAlert } from './useContractFormAlert';
import { useContractFormFields } from './useContractFormFields';

export function ContractForm({
  contract: c,
  organizations,
  organizationsLoading,
  organizationsError,
  pending,
  error,
  onSave,
  onCancel,
  onDirtyChange,
}: {
  contract?: Contract;
  organizations: ContractOrganization[];
  organizationsLoading?: boolean;
  organizationsError?: boolean;
  pending?: boolean;
  error?: string;
  onSave: (values: ContractInput) => void;
  onCancel: () => void;
  /** Informa se há alteração não salva em relação aos valores com que o formulário abriu. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const fields = useContractFormFields(c, onDirtyChange);
  const desks =
    organizations.find(
      (organization) => organization.id === fields.organizationId,
    )?.serviceDesks || [];
  const { validation, setValidation, alertRef, fail } =
    useContractFormAlert(error);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const problem = contractFormProblem(fields, desks);
        if (problem) {
          fail(problem);
          return;
        }
        setValidation('');
        onSave(buildContractInput(fields, c));
      }}
    >
      {(validation || error) && (
        <div ref={alertRef} tabIndex={-1} className="focus:outline-none">
          <EzAlert variant="error">{validation || error}</EzAlert>
        </div>
      )}
      <fieldset disabled={pending} className="min-w-0 space-y-6">
        <ContractFormStatusSection fields={fields} pending={pending} />
        <ContractFormIdentificationSection
          fields={fields}
          contract={c}
          organizations={organizations}
          organizationsLoading={organizationsLoading}
          organizationsError={organizationsError}
        />
        <ContractFormValiditySection fields={fields} />
        <ContractFormConditionsSection fields={fields} contract={c} />
        <ContractFormDesksSection
          fields={fields}
          contract={c}
          desks={desks}
          pending={pending}
        />
      </fieldset>
      {organizationsError && (
        <EzAlert variant="error">
          Erro ao carregar empresas. Feche o formulário e tente novamente.
        </EzAlert>
      )}
      <div className="flex justify-end gap-3">
        <EzButton
          type="button"
          variant="secondary"
          label="Cancelar"
          onClick={onCancel}
          disabled={pending}
        />
        <EzButton
          type="submit"
          label={pending ? 'Salvando...' : 'Salvar contrato'}
          disabled={pending || organizationsLoading || organizationsError}
        />
      </div>
    </form>
  );
}
