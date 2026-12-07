import type { Contract } from '../../hooks/useContracts';
import { EzMoneyInput, EzTextInput } from '../ds';
import {
  contractLegendClass,
  contractSectionClass,
} from './contractSectionClasses';
import type { ContractFormFields } from './useContractFormFields';

// Teto da API para valores em centavos (Int32): acima disso o campo recusa a digitação, em vez de a API recusar o envio.
const MAX_CENTS = 2147483647;

export function ContractFormConditionsSection({
  fields,
  contract: c,
}: {
  fields: ContractFormFields;
  contract?: Contract;
}) {
  const {
    type,
    hours,
    setHours,
    scope,
    setScope,
    price,
    setPrice,
    estimate,
    setEstimate,
    hourly,
    setHourly,
    monthly,
    setMonthly,
    rate,
    setRate,
    effectiveDay,
    setEffectiveDay,
  } = fields;
  return (
    <fieldset className={contractSectionClass}>
      <legend className={contractLegendClass}>Condições comerciais</legend>
      {['HOURS_LIMIT', 'MONTHLY_HOURS'].includes(type) && (
        <EzTextInput
          id="contract-hours"
          label="Franquia mensal (horas)"
          type="number"
          min="0"
          step="0.01"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
        />
      )}
      {type === 'FIXED_PROJECT' && (
        <>
          <EzTextInput
            id="contract-scope"
            label="Escopo aprovado"
            value={scope}
            onChange={(event) => setScope(event.target.value)}
          />
          <EzMoneyInput
            id="contract-price"
            label="Preço fechado (R$)"
            max={MAX_CENTS}
            value={price}
            onChange={setPrice}
          />
          <EzTextInput
            id="contract-estimate"
            label="Estimativa total (horas)"
            type="number"
            min="0"
            step="0.01"
            value={estimate}
            onChange={(event) => setEstimate(event.target.value)}
          />
          <p className="text-sm sm:col-span-2">
            A estimativa é global ao projeto. Horas adicionais aumentam o custo
            sem gerar cobrança automática.
          </p>
        </>
      )}
      {type === 'HOURLY' && (
        <EzMoneyInput
          id="contract-hourly"
          label="Hora avulsa (R$)"
          max={MAX_CENTS}
          value={hourly}
          onChange={setHourly}
        />
      )}
      {['HOURS_LIMIT', 'FIXED_COVERAGE', 'MONTHLY_HOURS'].includes(type) && (
        <>
          <EzMoneyInput
            id="contract-monthly"
            label="Valor mensal (R$)"
            max={MAX_CENTS}
            value={monthly}
            onChange={setMonthly}
          />
          <EzMoneyInput
            id="contract-rate"
            label="Hora excedente (R$)"
            max={MAX_CENTS}
            value={rate}
            onChange={setRate}
            message="Tarifa explícita obrigatória para aprovação. Zero é uma tarifa válida."
          />
        </>
      )}
      {c && (
        <EzTextInput
          id="contract-effective"
          label="Novas condições a partir de"
          type="date"
          value={effectiveDay}
          onChange={(event) => setEffectiveDay(event.target.value)}
          message="Informe a vigência de um aditivo. Apontamentos anteriores não são recalculados."
        />
      )}
    </fieldset>
  );
}
