// Linha 3 do formulário de apontamento: tipo de valorização, valor, faturável e o motivo da
// garantia ou bonificação (issue 674).
import type { ValuationType } from '../../hooks/useWorklogs';
import { EzComboBox, EzTextInput } from '../ds';
import type { WorklogFormFields } from './useWorklogFormFields';

export function TicketWorklogFormValuation({
  canSeeValuation,
  valuationType,
  setValuationType,
  setBillable,
  selectedValuationType,
  isAdmin,
  canViewValues,
  manualValue,
  setManualValue,
  bonusReason,
  setBonusReason,
}: Pick<
  WorklogFormFields,
  | 'valuationType'
  | 'setValuationType'
  | 'setBillable'
  | 'selectedValuationType'
  | 'manualValue'
  | 'setManualValue'
  | 'bonusReason'
  | 'setBonusReason'
> & {
  canSeeValuation: boolean;
  isAdmin: boolean;
  canViewValues: boolean;
}) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
        {canSeeValuation && (
          <EzComboBox
            id="worklog-valuation-type"
            data-testid="worklog-valuation-type-select"
            label="Tipo de Valorização"
            value={valuationType}
            onChange={(e) => {
              const next = e.target.value as ValuationType;
              setValuationType(next);
              if (['GUARANTEE', 'BONUS'].includes(next)) setBillable(false);
              else if (['GUARANTEE', 'BONUS'].includes(selectedValuationType))
                setBillable(true);
            }}
          >
            <option value="CONTRACT">Contrato</option>
            <option value="GUARANTEE">Garantia</option>
            {isAdmin && canViewValues && (
              <option value="MANUAL">Valor manual</option>
            )}
            {isAdmin && <option value="BONUS">Bonificação</option>}
          </EzComboBox>
        )}

        {canViewValues &&
          (valuationType === 'MANUAL' ? (
            <EzTextInput
              id="worklog-manual-value"
              label="Valor (R$)"
              type="number"
              min="0"
              step="0.01"
              data-testid="worklog-manual-value-input"
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value)}
              placeholder="0,00"
              required
            />
          ) : (
            <EzTextInput
              id="worklog-value-display"
              label="Valor"
              disabled
              value={
                ['GUARANTEE', 'BONUS'].includes(valuationType)
                  ? 'R$ 0,00'
                  : 'A calcular ao salvar'
              }
            />
          ))}

        {isAdmin && (
          <div className="pt-2">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-gray-700">
              <input
                type="checkbox"
                data-testid="worklog-billable-checkbox"
                checked={!['GUARANTEE', 'BONUS'].includes(valuationType)}
                disabled
                onChange={(e) => setBillable(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-600"
              />
              <span>Faturável ao cliente</span>
            </label>
          </div>
        )}
      </div>

      {['GUARANTEE', 'BONUS'].includes(valuationType) && (
        <EzTextInput
          id="worklog-bonus-reason"
          label="Motivo da garantia ou bonificação"
          required
          value={bonusReason}
          onChange={(event) => setBonusReason(event.target.value)}
          message="Receita zero, sem consumo de franquia. O esforço e seu custo permanecem registrados."
        />
      )}
    </>
  );
}
