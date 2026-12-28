import type { UseFormRegister } from 'react-hook-form';
import { EzCheck, EzTextArea, EzTextInput } from '../ds';
import type { OrgFormValues } from './organizationFormSchemas';

interface OrganizationCreateBillingCardProps {
  register: UseFormRegister<OrgFormValues>;
  dueDayError?: string;
}

export function OrganizationCreateBillingCard({
  register,
  dueDayError,
}: OrganizationCreateBillingCardProps) {
  return (
    <div className="bg-white rounded-[8px] border border-gray-200 p-4 space-y-4">
      <div className="border-b border-gray-100 pb-2.5">
        <h3 className="text-sm font-semibold text-gray-900">
          Parâmetros & Faturamento
        </h3>
        <p className="text-xs text-gray-500">
          Configurações de visibilidade, cobrança e observações do cliente.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <EzTextInput
          id="org-billing-emails-create"
          label="E-mails de Faturamento"
          placeholder="ex: financeiro@cliente.com"
          {...register('billingEmails')}
        />
        <EzTextInput
          id="org-billing-due-day-create"
          label="Dia de Vencimento"
          type="number"
          min="1"
          max="31"
          placeholder="ex: 10"
          hasError={!!dueDayError}
          message={dueDayError}
          {...register('billingDueDay')}
        />
        <div className="flex flex-col justify-center space-y-2 pt-2">
          <EzCheck
            id="org-visible"
            label="Visível para clientes"
            {...register('visibleToClients')}
          />
          <EzCheck
            id="org-quarterly"
            label="Faturamento quarteirizado"
            {...register('quarterlyBilling')}
          />
        </div>
      </div>

      <EzTextArea
        id="org-notes"
        label="Anotações"
        rows={3}
        {...register('notes')}
      />
    </div>
  );
}
