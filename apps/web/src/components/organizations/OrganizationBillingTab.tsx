import type { Dispatch, SetStateAction } from 'react';
import { CreditCard } from 'lucide-react';
import { EzButton, EzCheck } from '../ds';
import { OrganizationBillingFields } from './OrganizationBillingFields';
import { dueDayRangeError } from './organizationFormSchemas';
import type {
  OrganizationDetail,
  Organization,
  OrganizationMutation,
  OrganizationBillingDraft,
} from './organizationsPageTypes';

interface OrganizationBillingTabProps {
  orgDetail: OrganizationDetail;
  billingDraft: OrganizationBillingDraft | null;
  setBillingDraft: Dispatch<SetStateAction<OrganizationBillingDraft | null>>;
  updateOrgMutation: OrganizationMutation<Partial<Organization>>;
}

export function OrganizationBillingTab({
  orgDetail,
  billingDraft,
  setBillingDraft,
  updateOrgMutation,
}: OrganizationBillingTabProps) {
  return (
    <div className="space-y-6" data-testid="org-billing-tab-content">
      <div className="bg-white p-5 rounded-[12px] border border-gray-200 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-brand-600" />
            <div>
              <h4 className="text-sm font-semibold text-gray-900">
                Preferências de Faturamento & Cobrança
              </h4>
              <p className="text-xs text-gray-500">
                Configurações de regime financeiro, faturamento quarteirizado e
                canais de cobrança.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-gray-500">Regime atual:</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                (billingDraft?.quarterlyBilling ?? orgDetail.quarterlyBilling)
                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}
            >
              {(billingDraft?.quarterlyBilling ?? orgDetail.quarterlyBilling)
                ? 'Faturamento Quarteirizado'
                : 'Faturamento Direto'}
            </span>
          </div>
        </div>

        {/* Faturamento Quarteirizado card */}
        <div className="p-4 rounded-[8px] bg-gray-50 border border-gray-200">
          <div className="flex items-center gap-2">
            <EzCheck
              id="org-billing-quarterly-checkbox"
              label="Habilitar faturamento quarteirizado"
              // ORG-13 (#470): a ajuda é a mensagem do campo; sem erro o EzCheck não liga a mensagem ao input, então ligamos aqui.
              message="Os apontamentos e ordens de serviço deste cliente seguem o regime quarteirizado."
              aria-describedby="org-billing-quarterly-checkbox-message"
              checked={
                billingDraft?.quarterlyBilling ??
                orgDetail.quarterlyBilling === true
              }
              disabled={updateOrgMutation.isPending}
              onChange={(e) =>
                setBillingDraft((prev) => ({
                  ...prev,
                  quarterlyBilling: e.target.checked,
                }))
              }
            />
          </div>
        </div>
        <OrganizationBillingFields
          orgDetail={orgDetail}
          billingDraft={billingDraft}
          setBillingDraft={setBillingDraft}
        />
        <div className="flex justify-end pt-2 border-t border-gray-100">
          <EzButton
            size="small"
            disabled={
              updateOrgMutation.isPending ||
              !!dueDayRangeError(billingDraft?.billingDueDay)
            }
            onClick={() => {
              const payload: Partial<Organization> = {
                ...(billingDraft?.quarterlyBilling !== undefined
                  ? {
                      quarterlyBilling: billingDraft.quarterlyBilling,
                    }
                  : {}),
                ...(billingDraft?.billingEmails !== undefined
                  ? {
                      billingEmails: billingDraft.billingEmails,
                    }
                  : {}),
                ...(billingDraft?.billingDueDay !== undefined
                  ? {
                      billingDueDay:
                        typeof billingDraft.billingDueDay === 'number'
                          ? billingDraft.billingDueDay
                          : null,
                    }
                  : {}),
                ...(billingDraft?.billingMethod !== undefined
                  ? {
                      billingMethod: billingDraft.billingMethod,
                    }
                  : {}),
                ...(billingDraft?.billingNotes !== undefined
                  ? { billingNotes: billingDraft.billingNotes }
                  : {}),
              };
              updateOrgMutation.mutate(payload, {
                onSuccess: () => setBillingDraft(null),
              });
            }}
          >
            Salvar Preferências de Faturamento
          </EzButton>
        </div>
      </div>
    </div>
  );
}
