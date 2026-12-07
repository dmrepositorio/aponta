import type { Contract, ContractOrganization } from '../../hooks/useContracts';
import { EzCheck, EzComboBox, EzTextInput } from '../ds';
import {
  commercialModalities,
  isLegacyContract,
  modality,
} from './contractLabels';
import {
  contractLegendClass,
  contractWideSectionClass,
} from './contractSectionClasses';
import type { ContractFormFields } from './useContractFormFields';

export function ContractFormStatusSection({
  fields,
  pending,
}: {
  fields: ContractFormFields;
  pending?: boolean;
}) {
  const { active, setActive, approved, setApproved } = fields;
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-x-6 gap-y-2">
      <legend className="sr-only">Situação do contrato</legend>
      <EzCheck
        id="contract-active"
        label="Contrato ativo"
        checked={active}
        onChange={(e) => setActive(e.target.checked)}
        disabled={pending}
      />
      <EzCheck
        id="contract-approved"
        label="Condições comerciais aprovadas"
        checked={approved}
        onChange={(event) => setApproved(event.target.checked)}
        disabled={pending}
      />
    </fieldset>
  );
}

export function ContractFormIdentificationSection({
  fields,
  contract: c,
  organizations,
  organizationsLoading,
  organizationsError,
}: {
  fields: ContractFormFields;
  contract?: Contract;
  organizations: ContractOrganization[];
  organizationsLoading?: boolean;
  organizationsError?: boolean;
}) {
  const {
    name,
    setName,
    organizationId,
    setOrganizationId,
    setServiceDeskIds,
    type,
    setType,
  } = fields;
  return (
    <fieldset className={contractWideSectionClass}>
      <legend className={contractLegendClass}>Identificação</legend>
      <EzTextInput
        id="contract-name"
        label="Nome do contrato"
        maxLength={200}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <EzComboBox
        id="contract-organization"
        label="Empresa"
        required
        value={organizationId}
        onChange={(e) => {
          setOrganizationId(e.target.value);
          setServiceDeskIds([]);
        }}
        disabled={organizationsLoading || organizationsError}
      >
        <option value="">
          {organizationsLoading
            ? 'Carregando empresas...'
            : 'Selecione a empresa'}
        </option>
        {c?.organization &&
          !organizations.some((o) => o.id === c.organizationId) && (
            <option value={c.organizationId}>{c.organization.name}</option>
          )}
        {organizations.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </EzComboBox>
      <EzComboBox
        id="contract-type"
        label="Modalidade"
        value={type}
        onChange={(e) => setType(e.target.value)}
      >
        {c && isLegacyContract(c) && (
          <option value={c.type}>{modality(c)} — regularização pendente</option>
        )}
        {Object.entries(commercialModalities).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </EzComboBox>
    </fieldset>
  );
}

export function ContractFormValiditySection({
  fields,
}: {
  fields: ContractFormFields;
}) {
  const {
    startsAt,
    setStartsAt,
    endsAt,
    setEndsAt,
    adjustmentDate,
    setAdjustmentDate,
  } = fields;
  return (
    <fieldset className={contractWideSectionClass}>
      <legend className={contractLegendClass}>Vigência</legend>
      <EzTextInput
        id="contract-start"
        label="Início da vigência"
        type="date"
        value={startsAt}
        onChange={(e) => setStartsAt(e.target.value)}
      />
      <EzTextInput
        id="contract-end"
        label="Fim da vigência"
        message="Inclui todo o dia selecionado, no horário de Brasília."
        type="date"
        value={endsAt}
        onChange={(e) => setEndsAt(e.target.value)}
      />
      <EzTextInput
        id="contract-adjustment"
        label="Data de reajuste"
        type="date"
        value={adjustmentDate}
        onChange={(e) => setAdjustmentDate(e.target.value)}
      />
    </fieldset>
  );
}
