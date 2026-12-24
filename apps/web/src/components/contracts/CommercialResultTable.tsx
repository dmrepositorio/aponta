import { ReportExport } from '../reports/ReportExport';
import { commercialReport } from '../reports/financialReports';
import { useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { EzComboBox, EzEmptyCard, EzGridWrapper } from '../ds';
import { contractMoney, hoursLabel } from './contractLabels';
import './commercialResult.css';

export interface CommercialResult {
  contractId: string;
  contractName: string;
  organizationId: string;
  organizationName: string;
  type: string;
  period: string;
  effortMinutes: number;
  bonusMinutes: number;
  knownCostCents: number;
  unknownCostMinutes: number;
  incrementalRevenueCents: number;
  unknownRevenueMinutes: number;
  fixedRevenueCents: number | null;
  totalRevenueCents: number | null;
  resultCents: number | null;
  status: string;
  estimatedMinutes: number | null;
  remainingEstimateMinutes: number | null;
  projectPriceCents: number | null;
  hasIncompleteCosts: boolean;
}
const money = (cents: number | null) =>
  contractMoney(cents == null ? null : cents / 100);
const columns = [
  { field: 'contractName', label: 'Contrato / empresa', short: 'Contrato' },
  { field: 'effortMinutes', label: 'Esforço / bonificação', short: 'Esforço' },
  { field: 'totalRevenueCents', label: 'Receita gerencial', short: 'Receita' },
  {
    field: 'knownCostCents',
    label: 'Custo conhecido',
    short: 'Custo conhecido',
  },
  {
    field: 'resultCents',
    label: 'Resultado operacional estimado',
    short: 'Resultado',
  },
] as const;
type Field = (typeof columns)[number]['field'];
type Order = { field: Field; ascending: boolean };
const collator = new Intl.Collator('pt-BR', {
  numeric: true,
  sensitivity: 'base',
});

function compareResults(
  a: CommercialResult,
  b: CommercialResult,
  { field, ascending }: Order,
) {
  const left = a[field],
    right = b[field];
  // Ausência de apuração não é zero. Deve ficar no fim mesmo na ordem decrescente.
  if (left == null || right == null)
    return Number(left == null) - Number(right == null);
  const delta =
    typeof left === 'number' && typeof right === 'number'
      ? left - right
      : collator.compare(String(left), String(right));
  return ascending ? delta : -delta;
}

export function CommercialResultTable({
  rows,
  month = '',
  filtered = false,
}: {
  rows: CommercialResult[];
  month?: string;
  filtered?: boolean;
}) {
  const [order, setOrder] = useState<Order>();
  const selectId = useId();
  const activeHeader = useRef<HTMLButtonElement>(null);
  const mobileOrder = useRef<HTMLDivElement>(null);
  function restoreOrder() {
    // O cabeçalho fica oculto no cartão, que tem seu próprio seletor.
    activeHeader.current?.focus();
    if (document.activeElement !== activeHeader.current) {
      mobileOrder.current
        ?.querySelector<HTMLElement>('[role="combobox"]')
        ?.focus();
    }
    setOrder(undefined);
  }
  if (!rows.length) return <EzEmptyCard title="Nenhum contrato no período." />;
  const sorted = order
    ? [...rows].sort((a, b) => compareResults(a, b, order))
    : rows;
  const Arrow = order?.ascending ? ArrowUp : ArrowDown;
  function sortBy(field: Field) {
    setOrder({ field, ascending: order?.field !== field || !order.ascending });
  }
  return (
    <section
      className="commercial-results min-w-0 space-y-2"
      aria-label="Comparação de contratos"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-gray-700">
          {rows.length} {rows.length === 1 ? 'contrato' : 'contratos'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="ez-touch-target ez-focus rounded-control text-[13px] font-medium text-brand-700 enabled:cursor-pointer enabled:hover:underline disabled:text-gray-500"
            disabled={!order}
            onClick={restoreOrder}
          >
            Restaurar ordem
          </button>
          <ReportExport
            count={sorted.length}
            report={() => commercialReport(sorted, month, filtered)}
          />
        </div>
      </div>
      <div ref={mobileOrder} className="commercial-order items-end gap-2">
        <EzComboBox
          id={selectId}
          label="Ordenar por"
          value={order?.field ?? ''}
          onChange={(event) => {
            const column = columns.find((c) => c.field === event.target.value);
            setOrder(
              column ? { field: column.field, ascending: true } : undefined,
            );
          }}
        >
          <option value="">Ordem original</option>
          {columns.map((c) => (
            <option key={c.field} value={c.field}>
              {c.short}
            </option>
          ))}
        </EzComboBox>
        {order && (
          <button
            type="button"
            className="ez-focus ez-touch-target inline-flex shrink-0 h-11 items-center justify-center gap-1 rounded-control border border-gray-300 px-2 text-xs font-medium text-gray-800"
            aria-label={
              order.ascending
                ? 'Ordem crescente, inverter para decrescente'
                : 'Ordem decrescente, inverter para crescente'
            }
            onClick={() => sortBy(order.field)}
          >
            <Arrow className="size-4" aria-hidden="true" />
            {order.ascending ? 'Crescente' : 'Decrescente'}
          </button>
        )}
      </div>
      <EzGridWrapper
        tableLabel="Resultado gerencial por contrato"
        tableClassName="commercial-table sm:min-w-0 text-[13px]"
        className="rounded-[var(--radius-control)]"
      >
        <thead className="bg-gray-80 text-xs text-gray-700">
          <tr>
            {columns.map(({ field, label }) => {
              const active = order?.field === field;
              return (
                <th
                  key={field}
                  scope="col"
                  aria-sort={
                    active
                      ? order.ascending
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  }
                  className="p-3 text-right first:text-left"
                >
                  <span className="commercial-header-label">{label}</span>
                  <button
                    type="button"
                    className="ez-focus ez-touch-target inline-flex cursor-pointer items-center gap-1 text-inherit font-medium underline decoration-dotted underline-offset-4 hover:text-brand-700"
                    ref={active ? activeHeader : undefined}
                    onClick={() => sortBy(field)}
                  >
                    {label}
                    {active && (
                      <Arrow
                        aria-hidden="true"
                        className="size-4 shrink-0 text-brand-700"
                      />
                    )}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <CommercialRow key={`${row.contractId}-${row.period}`} row={row} />
          ))}
        </tbody>
      </EzGridWrapper>
    </section>
  );
}

function CommercialRow({ row }: { row: CommercialResult }) {
  return (
    <tr className="border-t border-gray-200 align-top hover:bg-grid-row-hover">
      <td className="p-3 font-medium text-gray-900">
        {row.contractName}
        <span className="block text-xs font-normal text-gray-600">
          {row.organizationName} ·{' '}
          {row.period === 'all' ? 'Projeto completo' : row.period}
        </span>
      </td>
      <td>
        <span className="commercial-label" aria-hidden="true">
          Esforço
        </span>
        <div>
          <span>{hoursLabel(row.effortMinutes / 60)}</span>
          <span className="block text-xs text-gray-600">
            Bonificação: {hoursLabel(row.bonusMinutes / 60)}
          </span>
          {row.remainingEstimateMinutes != null && (
            <span className="block text-xs text-gray-600">
              Estimativa restante:{' '}
              {hoursLabel(row.remainingEstimateMinutes / 60)}
            </span>
          )}
        </div>
      </td>
      <td>
        <span className="commercial-label" aria-hidden="true">
          Receita gerencial
        </span>
        <div>
          {money(row.totalRevenueCents)}
          <span className="block text-xs text-gray-600">
            Fixa: {money(row.fixedRevenueCents)}
          </span>
          <span className="block text-xs text-gray-600">
            Incremental: {money(row.incrementalRevenueCents)}
          </span>
          {row.unknownRevenueMinutes > 0 && (
            <span className="block text-xs text-amber-800">
              Receita incompleta: {row.unknownRevenueMinutes} min
            </span>
          )}
          {row.status === 'PARTIAL_MONTH_REVENUE_PENDING' && (
            <span className="block text-xs text-amber-800">
              Mês parcial: receita aguardando definição comercial.
            </span>
          )}
          {row.status === 'PROJECT_MONTH_REVENUE_UNALLOCATED' && (
            <span className="block text-xs text-gray-600">
              Preço global do empreito sem rateio mensal.
            </span>
          )}
        </div>
      </td>
      <td>
        <span className="commercial-label" aria-hidden="true">
          Custo conhecido
        </span>
        <div>
          {money(row.knownCostCents)}
          {row.hasIncompleteCosts && (
            <span className="block text-xs text-amber-800">
              Custo incompleto: {row.unknownCostMinutes} min sem custo
              cadastrado.
            </span>
          )}
        </div>
      </td>
      <td>
        <span className="commercial-label" aria-hidden="true">
          Resultado operacional estimado
        </span>
        <div>
          <strong className="font-semibold">
            {row.resultCents == null
              ? 'Resultado desconhecido'
              : money(row.resultCents)}
          </strong>
          {row.type === 'FIXED_PROJECT' && (
            <span className="block text-xs text-gray-600">
              Saldo parcial do projeto. Sem previsão de custo restante, não
              representa resultado final.
            </span>
          )}
        </div>
      </td>
    </tr>
  );
}
