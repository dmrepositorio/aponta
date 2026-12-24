import { BillingDetails } from './BillingDetails';
import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import './reportsBilling.css';
import { ReportExport } from './ReportExport';
import {
  billingReport,
  billingTotals,
  billingTotalLabel,
} from './financialReports';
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

const formatBrl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const LEGEND_KNOWN_ID = 'reports-legend-known-value';
const LEGEND_UNKNOWN_ID = 'reports-legend-unknown-valuation';

type BillingMetric =
  'billable' | 'nonBillable' | 'worked' | 'covered' | 'value' | 'unknown';
const BILLING_COLUMNS: {
  key: BillingMetric;
  label: string;
  describedBy?: string;
}[] = [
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
  BillingMetric | 'organization',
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
  billingQ: Pick<
    ReturnType<typeof useReportBilling>,
    'data' | 'isLoading' | 'isFetching' | 'isError' | 'error' | 'refetch'
  >;
  billingSort: SortState;
  setBillingSort: (sort: SortState) => void;
  contractsQ: Pick<ReturnType<typeof useContracts>, 'data'>;
  contractId: string;
  startMonth: string;
  endMonth: string;
  rangeInvalid: boolean;
  updateParams: (patch: Record<string, string>, replace?: boolean) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  function restoreOrder() {
    const root = panel.current;
    root?.querySelector<HTMLButtonElement>('th[aria-sort] button')?.focus();
    root?.querySelector<HTMLElement>('.billing-order [role=combobox]')?.focus();
    setBillingSort(null);
  }
  const Arrow = billingSort?.dir === 'desc' ? ArrowDown : ArrowUp;
  const ready = !rangeInvalid && !billingQ.isError && !billingQ.isLoading;
  const [client, setClient] = useState('');
  const clients = billingQ.data ?? [];
  const showClients = ready && (clients.length > 1 || !!client);
  const chargesHidden = clients.some((row) => row.chargesHidden);
  const selected = clients.find((row) => row.organizationId === client);
  const sorted = sortRows(
    client ? clients.filter((row) => row.organizationId === client) : clients,
    billingSort,
    BILLING_SORT_VALUES,
  );
  const contract = contractsQ.data?.find((item) => item.id === contractId);
  const contractName = contractId
    ? contract?.name || contract?.organization?.name || 'Contrato selecionado'
    : 'Contratos e avulsos';
  return (
    <section
      ref={panel}
      className="billing-report min-w-0 space-y-4"
      aria-label="Faturamento por cliente"
    >
      <p className="text-sm text-gray-600">
        {!ready || !clients.length
          ? 'Confira os valores disponíveis por cliente e período.'
          : chargesHidden
            ? 'Acesso somente aos apontamentos. Mensalidades não incluídas.'
            : 'Mensalidades e apontamentos por cliente. Sem mês final, as mensalidades vão até o mês atual.'}{' '}
        Ciclos no horário de São Paulo, sem emissão de cobrança.
      </p>
      <div
        className="billing-filters grid items-start gap-3"
        data-clients={showClients}
      >
        {showClients && (
          <div className="min-w-0">
            <EzComboBox
              id="billing-client"
              label="Cliente"
              value={client}
              onChange={(event) => setClient(event.target.value)}
            >
              <option value="">Todos os clientes</option>
              {client && !selected && (
                <option value={client}>Cliente sem dados neste período</option>
              )}
              {clients.map((row) => (
                <option key={row.organizationId} value={row.organizationId}>
                  {row.organizationName}
                </option>
              ))}
            </EzComboBox>
          </div>
        )}

        <EzComboBox
          id="billing-contract"
          label="Contrato"
          value={contractId}
          onChange={(event) => {
            updateParams({ contrato: event.target.value });
          }}
        >
          <option value="">Contratos e avulsos</option>
          {contractsQ.data
            ?.filter(
              (c) =>
                !client || c.organizationId === client || c.id === contractId,
            )
            .map((contract) => (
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
      {contractId && (
        <p className="text-sm text-gray-700">
          Exibindo apenas o contrato selecionado. Selecione “Contratos e
          avulsos” para conferir o total do cliente.
        </p>
      )}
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
      {ready && billingQ.data && !sorted.length && (
        <EzEmptyCard
          title="Nenhum dado financeiro no período."
          description="Amplie o período ou escolha outro contrato."
        />
      )}
      {ready && sorted.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-gray-700">
              {sorted.length} {sorted.length === 1 ? 'cliente' : 'clientes'}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="ez-touch-target ez-focus rounded-control text-[13px] font-medium text-brand-700 enabled:cursor-pointer enabled:hover:underline disabled:text-gray-500"
                disabled={!billingSort}
                onClick={restoreOrder}
              >
                Restaurar ordem
              </button>
              <ReportExport
                count={sorted.length}
                report={() =>
                  billingReport(
                    sorted,
                    [
                      selected?.organizationName,
                      contractId
                        ? 'Somente contrato ' + contractName
                        : contractName,
                    ]
                      .filter(Boolean)
                      .join(' • '),
                    startMonth,
                    endMonth,
                  )
                }
              />
            </div>
          </div>
          <div className="billing-order items-end gap-2">
            <EzComboBox
              id="billing-order"
              label="Ordenar por"
              value={billingSort?.key ?? ''}
              onChange={(event) =>
                setBillingSort(
                  event.target.value
                    ? { key: event.target.value, dir: 'asc' }
                    : null,
                )
              }
            >
              <option value="">Ordem original</option>
              <option value="organization">Cliente / Organização</option>
              {BILLING_COLUMNS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </EzComboBox>
            {billingSort && (
              <button
                type="button"
                className="ez-focus ez-touch-target inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-control border border-gray-300 px-2 text-xs font-medium text-gray-800"
                aria-label={
                  billingSort.dir === 'asc'
                    ? 'Ordem crescente, inverter para decrescente'
                    : 'Ordem decrescente, inverter para crescente'
                }
                onClick={() =>
                  setBillingSort(nextSort(billingSort, billingSort.key))
                }
              >
                <Arrow aria-hidden="true" className="size-4" />
                <span>
                  {billingSort.dir === 'asc' ? 'Crescente' : 'Decrescente'}
                </span>
              </button>
            )}
          </div>
          <EzGridWrapper
            tableClassName="billing-table sm:min-w-0 text-sm"
            tableLabel="Faturamento base por contrato"
          >
            <thead className="bg-gray-90">
              <tr>
                <SortableTh
                  compactLabelClassName="billing-header-label"
                  columnKey="organization"
                  label="Cliente / Organização"
                  sort={billingSort}
                  onSort={(key) => setBillingSort(nextSort(billingSort, key))}
                />
                {BILLING_COLUMNS.map((column) => (
                  <SortableTh
                    compactLabelClassName="billing-header-label"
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
                <BillingRow
                  key={item.organizationId}
                  name={item.organizationName}
                  amounts={item}
                  item={item}
                />
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200 bg-gray-90 font-semibold">
              <BillingRow
                name={billingTotalLabel(sorted)}
                amounts={billingTotals(sorted)}
                total
              />
            </tfoot>
          </EzGridWrapper>
          <ul className="space-y-1 text-[13px] text-gray-600">
            <li id={LEGEND_KNOWN_ID}>
              Valor conhecido: soma dos valores apurados{' '}
              {chargesHidden
                ? 'dos apontamentos'
                : 'de mensalidades e apontamentos'}
              . Itens pendentes ficam fora da soma.
            </li>
            <li id={LEGEND_UNKNOWN_ID}>
              Sem valorização: quantidade de apontamentos sem valor calculado.
            </li>
          </ul>
        </>
      )}
    </section>
  );
}

function BillingRow({
  name,
  amounts,
  total = false,
  item,
}: {
  name: string;
  amounts: ReturnType<typeof billingTotals>;
  total?: boolean;
  item?: BillingItem;
}) {
  const values: Record<BillingMetric, string | number> = {
    billable: formatHours(amounts.billableMinutes),
    nonBillable: formatHours(amounts.nonBillableMinutes),
    worked: formatHours(amounts.billableMinutes + amounts.nonBillableMinutes),
    covered:
      formatHours(amounts.coveredMinutes) +
      ' / ' +
      formatHours(amounts.excessMinutes),
    value: formatBrl(amounts.totalValueCents),
    unknown: amounts.unknownValuationCount,
  };
  return (
    <tr className={total ? undefined : 'hover:bg-gray-90'}>
      <th scope="row" className="text-left font-semibold">
        {name && <span>{name}</span>}
        {item && <BillingDetails item={item} />}
      </th>
      {BILLING_COLUMNS.map(({ key, label, describedBy }) => (
        <td
          key={key}
          aria-describedby={describedBy}
          className="text-right tabular-nums"
        >
          <span className="billing-label" aria-hidden="true">
            {label}
          </span>
          <span
            className={
              key === 'worked' || key === 'value' ? 'font-semibold' : undefined
            }
          >
            {values[key]}
            {key === 'value' && item?.monthlyFeeCents != null && (
              <span className="block text-xs font-normal text-gray-600">
                Mensalidades: {formatBrl(item.monthlyFeeCents)}
                <span className="block">
                  Apontamentos:{' '}
                  {formatBrl(item.totalValueCents - item.monthlyFeeCents)}
                </span>
              </span>
            )}
          </span>
        </td>
      ))}
    </tr>
  );
}
