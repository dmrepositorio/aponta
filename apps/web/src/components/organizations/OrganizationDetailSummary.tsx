import { EzCheck } from '../ds';
import { formatCnpj, formatCpf } from '../../lib/documents';
import type {
  OrganizationDetail,
  Organization,
  PendingConfirm,
  OrganizationMutation,
} from './organizationsPageTypes';

interface OrganizationDetailSummaryProps {
  orgDetail: OrganizationDetail;
  updateOrgMutation: OrganizationMutation<Partial<Organization>>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
}

export function OrganizationDetailSummary({
  orgDetail,
  updateOrgMutation,
  setPendingConfirm,
}: OrganizationDetailSummaryProps) {
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-semibold text-gray-900">
          {orgDetail.name}
        </h2>
        <div className="flex items-center gap-2 text-sm">
          <EzCheck
            id="org-active-toggle"
            label="Cliente ativo"
            checked={orgDetail.active !== false}
            disabled={updateOrgMutation.isPending}
            onChange={(e) => {
              if (e.target.checked) {
                updateOrgMutation.mutate({ active: true });
                return;
              }
              setPendingConfirm({
                title: 'Inativar cliente?',
                message: `${orgDetail.name} deixará de constar como cliente ativo. Os usuários, as mesas e os tickets do cliente continuam cadastrados, mas revise-os antes de confirmar. Você pode reativar o cliente depois.`,
                variant: 'warning',
                onConfirm: () => updateOrgMutation.mutate({ active: false }),
              });
            }}
          />
        </div>
      </div>

      {/* Painel principal padronizado (Sankhya ERP Form Mode) */}
      <div className="bg-surface rounded-[8px] border border-gray-200 p-4 space-y-4">
        <div className="border-b border-gray-100 pb-2.5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Dados do Parceiro / Cliente
            </h3>
            <p className="text-xs text-gray-500">
              Dados cadastrais principais do cliente.
            </p>
          </div>
          <div className="text-xs text-gray-600 font-mono">
            ID: {orgDetail.id}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-sm">
          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-500">CPF/CNPJ</span>
            <div className="text-gray-900 font-medium text-sm font-mono">
              {orgDetail.documentType === 'CPF'
                ? formatCpf(orgDetail.cpf) || '—'
                : formatCnpj(orgDetail.cnpj) || '—'}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-500">
              Inscrição Estadual
            </span>
            <div className="text-gray-900 font-medium text-sm">
              {orgDetail.stateRegistration || '—'}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-500">
              Inscrição Municipal
            </span>
            <div className="text-gray-900 font-medium text-sm">
              {orgDetail.municipalRegistration || '—'}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-500">
              Recursos cadastrados
            </span>
            <div className="text-gray-900 font-medium text-sm">
              -- / 0 disponíveis / 0 em uso
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-500">
              Pasta de Trabalho
            </span>
            <div className="text-gray-900 font-medium text-sm">
              {orgDetail.workFolder || '—'}
            </div>
          </div>
          <div className="flex items-center gap-2 pt-3">
            <EzCheck
              id="org-visible-toggle"
              label="Visível para clientes"
              checked={orgDetail.visibleToClients !== false}
              disabled={updateOrgMutation.isPending}
              onChange={(e) =>
                updateOrgMutation.mutate({
                  visibleToClients: e.target.checked,
                })
              }
            />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium text-gray-500">
              Agentes inteligentes
            </span>
            <div className="text-gray-900 font-medium text-sm">
              -- / 0 disponíveis / 0 em uso
            </div>
          </div>

          <div className="col-span-1 md:col-span-2 space-y-1">
            <span className="text-xs font-medium text-gray-500">Anotações</span>
            <div className="text-gray-900 font-medium text-sm">
              {orgDetail.notes || '—'}
            </div>
          </div>
          <div className="flex items-center gap-2 pt-3">
            <EzCheck
              id="org-quarterly-toggle"
              label="Faturamento quarteirizado"
              checked={orgDetail.quarterlyBilling === true}
              disabled={updateOrgMutation.isPending}
              onChange={(e) =>
                updateOrgMutation.mutate({
                  quarterlyBilling: e.target.checked,
                })
              }
            />
          </div>
        </div>
      </div>
    </>
  );
}
