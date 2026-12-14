import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useReportWorkload, useReportBilling } from '../hooks/useReports';
import {
  useCanViewTicketValues,
  useHasPermission,
} from '../hooks/usePermissions';
import {
  EzPageHeader,
  EzPageLayout,
  EzTabs,
  ezTabId,
  ezTabPanelId,
} from '../components/ds';
import { useContracts } from '../hooks/useContracts';
import { billingMonthStartIso } from '../lib/billingTime';
import { CommercialReport } from '../components/contracts/CommercialReport';
import { ReportsWorkloadTab } from '../components/reports/ReportsWorkloadTab';
import { ReportsBillingTab } from '../components/reports/ReportsBillingTab';
import type { SortState } from '../components/reports/ReportsSortableTable';

type TabId = 'WORKLOAD' | 'BILLING' | 'COMMERCIAL';

const TABS_ID_PREFIX = 'reports';
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function ReportsPage() {
  const [workloadSort, setWorkloadSort] = useState<SortState>(null);
  const [billingSort, setBillingSort] = useState<SortState>(null);
  // REP-07: aba e filtros de faturamento vivem na query string (?aba=&contrato=&de=&ate=).
  const [searchParams, setSearchParams] = useSearchParams();
  const updateParams = (patch: Record<string, string>, replace = true) =>
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace },
    );
  const monthParam = (key: string) => {
    const value = searchParams.get(key) ?? '';
    return MONTH_PATTERN.test(value) ? value : '';
  };

  // DMTE-479: valor só com VIEW_TICKET_VALUES; o role continua como recorte.
  const canViewValues = useCanViewTicketValues();
  // #556 Lote 4c: com a flag ligada, usa permissões granulares; sem flag usa role (retrocompatível).
  const canSeeAdminReports = useHasPermission('VIEW_ADMIN_REPORTS');
  const canSeeClientStatement = useHasPermission(
    'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT',
  );
  // canViewValues é pré-requisito para ver valores financeiros (faturamento e comercial).
  const canSeeBilling =
    canViewValues && (canSeeAdminReports || canSeeClientStatement);
  const contractId = searchParams.get('contrato') ?? '';
  const startMonth = monthParam('de');
  const endMonth = monthParam('ate');
  const contractsQ = useContracts();

  const workloadQ = useReportWorkload();
  // REP-03: início depois do fim não vira consulta; o campo final mostra o erro.
  const rangeInvalid = !!startMonth && !!endMonth && startMonth > endMonth;
  const billingQ = useReportBilling(canSeeBilling && !rangeInvalid, {
    contractId: contractId || undefined,
    startDate: startMonth ? billingMonthStartIso(startMonth) : undefined,
    endDate: endMonth ? billingMonthStartIso(endMonth) : undefined,
  });

  const tabs = [
    { id: 'WORKLOAD' as const, label: 'Carga de Trabalho' },
    ...(canSeeBilling
      ? [{ id: 'BILLING' as const, label: 'Faturamento Base' }]
      : []),
    // #556 Lote 4c: Resultado gerencial usa VIEW_ADMIN_REPORTS.
    ...(canViewValues && canSeeAdminReports
      ? [{ id: 'COMMERCIAL' as const, label: 'Resultado gerencial' }]
      : []),
  ];
  // A aba pedida na URL só vale se o usuário a enxerga; senão cai em Carga de Trabalho.
  const activeTab: TabId =
    tabs.find((tab) => tab.id === searchParams.get('aba'))?.id ?? 'WORKLOAD';

  return (
    <EzPageLayout header={<EzPageHeader title="Relatórios" />}>
      <div className="space-y-6">
        <EzTabs
          tabs={tabs}
          idPrefix={TABS_ID_PREFIX}
          activeTab={activeTab}
          onChange={(id) => updateParams({ aba: String(id) }, false)}
        />
        <div
          role="tabpanel"
          id={ezTabPanelId(TABS_ID_PREFIX, activeTab)}
          aria-labelledby={ezTabId(TABS_ID_PREFIX, activeTab)}
          className="space-y-6"
        >
          {activeTab === 'COMMERCIAL' &&
            canViewValues &&
            canSeeAdminReports && (
              <CommercialReport contracts={contractsQ.data || []} />
            )}

          {activeTab === 'WORKLOAD' && (
            <ReportsWorkloadTab
              workloadQ={workloadQ}
              workloadSort={workloadSort}
              setWorkloadSort={setWorkloadSort}
            />
          )}

          {activeTab === 'BILLING' && canSeeBilling && (
            <ReportsBillingTab
              billingQ={billingQ}
              billingSort={billingSort}
              setBillingSort={setBillingSort}
              contractsQ={contractsQ}
              contractId={contractId}
              startMonth={startMonth}
              endMonth={endMonth}
              rangeInvalid={rangeInvalid}
              updateParams={updateParams}
            />
          )}
        </div>
      </div>
    </EzPageLayout>
  );
}
