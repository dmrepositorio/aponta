import { ReportExport } from './ReportExport';
import { billingReport } from './financialReports';
import axios from 'axios';
import type { useReportBilling, BillingItem } from '../../hooks/useReports';
import type { useContracts } from '../../hooks/useContracts';
import {
  EzAlert,
  EzButton,
  EzComboBox,
  EzEmptyCard,
  EzGridWrapper,
  EzTextInput,
  EzSpinner,
} from '../ds';
import {
  SortableTh,
  formatHours,
  nextSort,
  sortRows,
  type SortState,
} from './ReportsSortableTable';

const billingErrorStatus = (error: unknown) =>
  axios.isAxiosError(error) ? error.response?.status : undefined;

// REP-02: a mensagem segue o status; só o 400 aponta o período.
function billingErrorMessage(error: unknown): string {
  const status = billingErrorStatus(error);
  if (status === 400) {
    return 'Não foi possível carregar o relatório. Verifique o período selecionado.';
  }
  if (status === 403) {
    return 'Você não tem permissão para ver o faturamento.';
  }
  return 'Falha temporária ao carregar o faturamento. Tente novamente em instantes.';
}

const sumBy = <T,>(rows: T[], pick: (row: T) => number) =>
  rows.reduce((sum, row) => sum + pick(row), 0);

const formatBrl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const LEGEND_KNOWN_ID = 'reports-legend-known-value';
const LEGEND_UNKNOWN_ID = 'reports-legend-unknown-valuation';

const BILLING_COLUMNS: { key: string; label: string; describedBy?: string }[] =
  [
    { key: 'billable', label: 'Horas Faturáveis' },
    { key: 'nonBillable', label: 'Horas Não Faturáveis' },
    { key: 'worked', label: 'Total Trabalhado' },
    { key: 'covered', label: 'Coberto / Excedente' },
    { key: 'value', label: 'Valor conhecido', describedBy: LEGEND_KNOWN_ID },
    {
      key: 'unknown',
      label: 'Sem valorização',
      describedBy: LEGEND_UNKNOWN_ID,
    },
  ];

const BILLING_SORT_VALUES: Record<
  string,
  (item: BillingItem) => string | number
> = {
  organization: (item) => item.organizationName,
  billable: (item) => item.billableMinutes,
  nonBillable: (item) => item.nonBillableMinutes,
  worked: (item) => item.billableMinutes + item.nonBillableMinutes,
  covered: (item) => item.coveredMinutes,
  value: (item) => item.totalValueCents,
  unknown: (item) => item.unknownValuationCount,
};

// Filtros (query string), consulta e ordenação ficam na ReportsPage: a aba
// recebe os valores prontos e não muda a ordem das chamadas à API.
export function ReportsBillingTab({
  billingQ,
  billingSort,
  setBillingSort,
  contractsQ,
  contractId,
  startMonth,
  endMonth,
  rangeInvalid,
  updateParams,
}: {
  billingQ: ReturnType<typeof useReportBilling>;
  billingSort: SortState;
  setBillingSort: (sort: SortState) => void;
  contractsQ: ReturnType<typeof useContracts>;
  contractId: string;
  startMonth: string;
  endMonth: string;
  rangeInvalid: boolean;
  updateParams: (patch: Record<string, string>, replace?: boolean) => void;
}) {
  const sorted = sortRows(
    billingQ.data ?? [],
    billingSort,
    BILLING_SORT_VALUES,
  );
  const contract = contractsQ.data?.find((item) => item.id === contractId);
  const contractName = contractId
    ? contract?.name || contract?.organization?.name || 'Contrato selecionado'
    : 'Todos os contratos';
  return (
    <>
      <p className="text-sm text-gray-600">
        Valores informativos dos apontamentos, sem emissão de cobrança ou
        mensalidade. Ciclos mensais em America/Sao_Paulo; valores históricos
        preservados.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <EzComboBox
          id="billing-contract"
          label="Contrato"
          value={contractId}
          onChange={(event) => updateParams({ contrato: event.target.value })}
        >
          <option value="">Todos os contratos</option>
          {contractsQ.data?.map((contract) => (
            <option key={contract.id} value={contract.id}>
              {contract.name || contract.organization?.name || contract.id}
            </option>
          ))}
        </EzComboBox>
        <EzTextInput
          id="billing-start-month"
          label="Ciclos desde"
          type="month"
          value={startMonth}
          onChange={(event) => updateParams({ de: event.target.value })}
        />
        <EzTextInput
          id="billing-end-month"
          label="Ciclos até"
          type="month"
          value={endMonth}
          hasError={rangeInvalid}
          message={
            rangeInvalid
              ? 'O mês final não pode ser anterior ao início.'
              : 'O mês escolhido não é incluído no relatório.'
          }
          onChange={(event) => updateParams({ ate: event.target.value })}
        />
        {(startMonth || endMonth) && (
          <EzButton
            variant="tertiary"
            onClick={() => updateParams({ de: '', ate: '' })}
          >
            Limpar período
          </EzButton>
        )}
      </div>
      {billingQ.isError && (
        <EzAlert
          variant="error"
          action={
            billingErrorStatus(billingQ.error) === 400 ||
            billingErrorStatus(billingQ.error) === 403 ? undefined : (
              <EzButton
                variant="secondary"
                size="small"
                loading={billingQ.isFetching}
                onClick={() => void billingQ.refetch()}
              >
                Tentar de novo
              </EzButton>
            )
          }
        >
          {billingErrorMessage(billingQ.error)}
        </EzAlert>
      )}
      {billingQ.isLoading && (
        <div className="flex justify-center p-4">
          <EzSpinner label="Carregando faturamento..." />
        </div>
      )}
      {!billingQ.isLoading && billingQ.data?.length === 0 && (
        <EzEmptyCard
          title="Nenhum dado financeiro no período."
          description="Amplie o período ou escolha outro contrato."
        />
      )}
      {billingQ.data && billingQ.data.length > 0 && (
        <>
          {!rangeInvalid && !billingQ.isError && (
            <div className="flex justify-end">
              <ReportExport
                count={sorted.length}
                report={() =>
                  billingReport(sorted, contractName, startMonth, endMonth)
                }
              />
            </div>
          )}
          <EzGridWrapper tableLabel="Faturamento base por contrato">
            <thead className="bg-gray-90">
              <tr>
                <SortableTh
                  columnKey="organization"
                  label="Cliente / Organização"
                  sort={billingSort}
                  onSort={(key) => setBillingSort(nextSort(billingSort, key))}
                />
                {BILLING_COLUMNS.map((column) => (
                  <SortableTh
                    key={column.key}
                    columnKey={column.key}
                    label={column.label}
                    align="right"
                    describedBy={column.describedBy}
                    sort={billingSort}
                    onSort={(key) => setBillingSort(nextSort(billingSort, key))}
                  />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.map((item) => (
                <tr key={item.organizationId} className="hover:bg-gray-90">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {item.organizationName}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900 tabular-nums">
                    {formatHours(item.billableMinutes)}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-600 tabular-nums">
                    {formatHours(item.nonBillableMinutes)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900 tabular-nums">
                    {formatHours(
                      item.billableMinutes + item.nonBillableMinutes,
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatHours(item.coveredMinutes)} /{' '}
                    {formatHours(item.excessMinutes)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatBrl(item.totalValueCents)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {item.unknownValuationCount}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200 bg-gray-90">
              <tr>
                <th
                  scope="row"
                  className="px-4 py-3 text-left font-semibold text-gray-900"
                >
                  Total
                </th>
                <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                  {formatHours(
                    sumBy(billingQ.data, (item) => item.billableMinutes),
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                  {formatHours(
                    sumBy(billingQ.data, (item) => item.nonBillableMinutes),
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                  {formatHours(
                    sumBy(
                      billingQ.data,
                      (item) => item.billableMinutes + item.nonBillableMinutes,
                    ),
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                  {formatHours(
                    sumBy(billingQ.data, (item) => item.coveredMinutes),
                  )}{' '}
                  /{' '}
                  {formatHours(
                    sumBy(billingQ.data, (item) => item.excessMinutes),
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                  {formatBrl(
                    sumBy(billingQ.data, (item) => item.totalValueCents),
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                  {sumBy(billingQ.data, (item) => item.unknownValuationCount)}
                </td>
              </tr>
            </tfoot>
          </EzGridWrapper>
          <ul className="space-y-1 text-[13px] text-gray-600">
            <li id={LEGEND_KNOWN_ID}>
              Valor conhecido: soma dos valores calculados dos apontamentos.
            </li>
            <li id={LEGEND_UNKNOWN_ID}>
              Sem valorização: quantidade de apontamentos sem valor calculado.
            </li>
          </ul>
        </>
      )}
    </>
  );
}
