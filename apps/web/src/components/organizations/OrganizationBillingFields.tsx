import type { Dispatch, SetStateAction } from 'react';
import { EzComboBox, EzTextArea, EzTextInput } from '../ds';
import { dueDayRangeError } from './organizationFormSchemas';
import type {
  OrganizationDetail,
  OrganizationBillingDraft,
} from './organizationsPageTypes';

interface OrganizationBillingFieldsProps {
  orgDetail: OrganizationDetail;
  billingDraft: OrganizationBillingDraft | null;
  setBillingDraft: Dispatch<SetStateAction<OrganizationBillingDraft | null>>;
}

export function OrganizationBillingFields({
  orgDetail,
  billingDraft,
  setBillingDraft,
}: OrganizationBillingFieldsProps) {
  const dueDayError = dueDayRangeError(billingDraft?.billingDueDay);
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1">
          <EzTextInput
            id="org-billing-emails"
            label="E-mails para Envio de Cobrança / Faturas"
            placeholder="ex: financeiro@empresa.com.br, faturas@empresa.com.br"
            value={
              billingDraft?.billingEmails ?? (orgDetail.billingEmails || '')
            }
            onChange={(e) =>
              setBillingDraft((prev) => ({
                ...prev,
                billingEmails: e.target.value,
              }))
            }
          />
          <span className="text-xs text-gray-600 block">
            E-mails que receberão as notificações e relatórios de faturamento
            (separados por vírgula).
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <EzTextInput
              id="org-billing-due-day"
              label="Dia de Vencimento"
              type="number"
              min="1"
              max="31"
              hasError={!!dueDayError}
              message={dueDayError}
              placeholder="ex: 10"
              value={
                billingDraft?.billingDueDay !== undefined
                  ? String(billingDraft.billingDueDay)
                  : orgDetail.billingDueDay
                    ? String(orgDetail.billingDueDay)
                    : ''
              }
              onChange={(e) =>
                setBillingDraft((prev) => ({
                  ...prev,
                  billingDueDay: e.target.value
                    ? parseInt(e.target.value, 10)
                    : '',
                }))
              }
            />
            <span className="text-xs text-gray-600 block">
              Dia do mês (1 a 31).
            </span>
          </div>

          <div className="space-y-1">
            <EzComboBox
              id="org-billing-method"
              label="Forma de Pagamento"
              value={
                billingDraft?.billingMethod ??
                (orgDetail.billingMethod || 'BOLETO')
              }
              onChange={(e) =>
                setBillingDraft((prev) => ({
                  ...prev,
                  billingMethod: e.target.value,
                }))
              }
            >
              <option value="BOLETO">Boleto Bancário</option>
              <option value="PIX">PIX</option>
              <option value="TRANSFERENCIA">Transferência</option>
              <option value="CARTAO">Cartão de Crédito</option>
            </EzComboBox>
            <span className="text-xs text-gray-600 block">
              Método preferencial.
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <EzTextArea
          id="org-billing-notes"
          label="Instruções e Observações de Faturamento"
          placeholder="Ex: Emissão de nota com ordem de compra específica; chave PIX CNPJ; faturamento consolidado mensal..."
          rows={3}
          value={billingDraft?.billingNotes ?? (orgDetail.billingNotes || '')}
          onChange={(e) =>
            setBillingDraft((prev) => ({
              ...prev,
              billingNotes: e.target.value,
            }))
          }
        />
      </div>
    </>
  );
}
