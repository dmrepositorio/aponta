import type { BillingItem, WorkloadItem } from '../../hooks/useReports';
import type { CommercialResult } from '../contracts/CommercialResultTable';

export type ReportCell = string | number;
export interface FinancialReport {
  title: string;
  file: string;
  context: string;
  note: string;
  columns: { label: string; width: number; format?: string }[];
  rows: ReportCell[][];
  totals?: ReportCell[];
  details?: FinancialReport;
}
const currency = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
const hours = '0.00" h"';
const amount = (cents: number | null) =>
  cents === null ? 'Não informado' : cents / 100;
const periodLabel = (period: string) =>
  period === 'all' ? 'Projeto completo' : period;
const time = (minutes: number) => minutes / 60;
function warnings(row: CommercialResult) {
  const notes = [];
  if (row.unknownRevenueMinutes > 0)
    notes.push(`Receita incompleta: ${row.unknownRevenueMinutes} min.`);
  if (row.hasIncompleteCosts)
    notes.push(
      `Custo incompleto: ${row.unknownCostMinutes} min sem custo cadastrado.`,
    );
  if (row.status === 'PARTIAL_MONTH_REVENUE_PENDING')
    notes.push('Mês parcial: receita aguardando definição comercial.');
  if (row.status === 'PROJECT_MONTH_REVENUE_UNALLOCATED')
    notes.push('Preço global do empreito sem rateio mensal.');
  if (row.type === 'FIXED_PROJECT')
    notes.push(
      'Saldo parcial do projeto, sem previsão de custo restante. Não representa resultado final.',
    );
  return notes.join(' ');
}

export function commercialReport(
  rows: CommercialResult[],
  month: string,
  filtered: boolean,
): FinancialReport {
  return {
    title: 'Resultado gerencial',
    file: 'resultado-gerencial',
    context: [
      filtered ? rows[0].contractName : 'Todos os contratos',
      month || [...new Set(rows.map((r) => periodLabel(r.period)))].join(' / '),
    ].join('   •   '),
    note: 'Resultado operacional estimado. Valores sem apuração não equivalem a zero.',
    columns: [
      { label: 'Contrato', width: 34 },
      { label: 'Empresa', width: 30 },
      { label: 'Período', width: 22 },
      { label: 'Esforço', width: 16, format: hours },
      { label: 'Bonificação', width: 18, format: hours },
      { label: 'Estimativa restante', width: 23, format: hours },
      { label: 'Receita gerencial', width: 23, format: currency },
      { label: 'Receita fixa', width: 21, format: currency },
      { label: 'Incremental', width: 21, format: currency },
      { label: 'Custo conhecido', width: 23, format: currency },
      { label: 'Resultado estimado', width: 28, format: currency },
      { label: 'Observações', width: 58 },
    ],
    rows: rows.map((r) => [
      r.contractName,
      r.organizationName,
      periodLabel(r.period),
      time(r.effortMinutes),
      time(r.bonusMinutes),
      r.remainingEstimateMinutes === null
        ? '—'
        : time(r.remainingEstimateMinutes),
      amount(r.totalRevenueCents),
      amount(r.fixedRevenueCents),
      amount(r.incrementalRevenueCents),
      amount(r.knownCostCents),
      r.resultCents === null ? 'Resultado desconhecido' : amount(r.resultCents),
      warnings(r),
    ]),
  };
}

type BillingAmounts = Pick<
  BillingItem,
  | 'billableMinutes'
  | 'nonBillableMinutes'
  | 'coveredMinutes'
  | 'excessMinutes'
  | 'totalValueCents'
  | 'unknownValuationCount'
>;
function billingLine(name: string, r: BillingAmounts) {
  return [
    name,
    time(r.billableMinutes),
    time(r.nonBillableMinutes),
    time(r.billableMinutes + r.nonBillableMinutes),
    time(r.coveredMinutes),
    time(r.excessMinutes),
    amount(r.totalValueCents),
    r.unknownValuationCount,
  ];
}
export function billingTotals(rows: BillingItem[]) {
  const sum = (field: keyof BillingAmounts) =>
    rows.reduce((acc, r) => acc + r[field], 0);
  return {
    billableMinutes: sum('billableMinutes'),
    nonBillableMinutes: sum('nonBillableMinutes'),
    coveredMinutes: sum('coveredMinutes'),
    excessMinutes: sum('excessMinutes'),
    totalValueCents: sum('totalValueCents'),
    unknownValuationCount: sum('unknownValuationCount'),
  };
}
export function pendingCount(item: BillingItem) {
  // O extrato restrito informa a contagem sem enviar a composição financeira.
  if (item.chargesHidden) return item.unknownValuationCount;
  return item.entries?.filter((entry) => entry.amountCents == null).length ?? 0;
}
export const billingTotalLabel = (rows: BillingItem[]) =>
  rows.some(pendingCount) ? 'Total conhecido (parcial)' : 'Total';

function billingDetails(
  rows: BillingItem[],
  context: string,
): FinancialReport | undefined {
  const lines = rows.flatMap((item) =>
    (item.entries ?? []).map((entry) => [
      item.organizationName,
      entry.period,
      entry.contract,
      entry.source || '—',
      entry.kind,
      entry.source ? time(entry.minutes) : '—',
      entry.amountCents === null ? 'Pendente' : amount(entry.amountCents),
      item.quarterlyBilling ? 'Trimestral' : '—',
    ]),
  );
  if (!lines.length) return;
  return {
    title: 'Composição',
    file: 'composicao',
    context,
    note: 'Valores pendentes ficam fora da soma. A competência identifica o período do serviço, não a data de cobrança.',
    columns: [
      { label: 'Cliente', width: 36 },
      { label: 'Competência', width: 20 },
      { label: 'Contrato', width: 35 },
      { label: 'Chamado', width: 21 },
      { label: 'Componente', width: 34 },
      { label: 'Horas', width: 16, format: hours },
      { label: 'Valor', width: 20, format: currency },
      { label: 'Cobrança', width: 20 },
    ],
    rows: lines,
  };
}

export function billingReport(
  rows: BillingItem[],
  contract: string,
  start: string,
  end: string,
): FinancialReport {
  const context = [
    contract,
    start && 'Desde ' + start,
    end
      ? 'Até ' + end + ' (exclusivo)'
      : rows.some((r) => r.chargesHidden)
        ? 'Sem fim definido'
        : 'Mensalidades até o mês atual',
  ]
    .filter(Boolean)
    .join('   •   ');
  return {
    title: 'Faturamento Base',
    file: 'faturamento-base',
    context,
    details: billingDetails(rows, context),
    note: rows.some((r) => r.chargesHidden)
      ? 'Somente apontamentos. Mensalidades não incluídas por restrição de acesso.'
      : 'Ciclos de São Paulo. Soma de mensalidades e apontamentos conhecidos. Pendências ficam fora do total. Sem valorização conta apontamentos sem valor.',
    columns: [
      { label: 'Cliente / Organização', width: 36 },
      { label: 'Faturáveis', width: 18, format: hours },
      { label: 'Não faturáveis', width: 20, format: hours },
      { label: 'Total trabalhado', width: 22, format: hours },
      { label: 'Coberto', width: 16, format: hours },
      { label: 'Excedente', width: 17, format: hours },
      { label: 'Valor conhecido', width: 23, format: currency },
      { label: 'Sem valorização', width: 22 },
    ],
    rows: rows.map((r) => billingLine(r.organizationName, r)),
    totals: billingLine(billingTotalLabel(rows), billingTotals(rows)),
  };
}

export const workloadMinutes = (rows: WorkloadItem[]) =>
  rows.reduce((sum, item) => sum + item.totalMinutes, 0);

export function workloadReport(
  rows: WorkloadItem[],
  filter: string,
): FinancialReport {
  return {
    title: 'Carga de trabalho por atendente',
    file: 'carga-de-trabalho',
    context:
      'Todo o histórico disponível' +
      (filter ? ' · Busca por “' + filter + '”' : ''),
    note: 'Total calculado em minutos, antes do arredondamento das horas.',
    columns: [
      { label: 'Atendente', width: 55 },
      { label: 'Tempo apontado', width: 28, format: hours },
    ],
    rows: rows.map((item) => [item.agentName, time(item.totalMinutes)]),
    totals: [filter ? 'Total filtrado' : 'Total', time(workloadMinutes(rows))],
  };
}
