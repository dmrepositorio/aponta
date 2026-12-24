import { BadRequestException } from '@nestjs/common';
import type {
  ContractLifecycleEvent,
  ContractTerm,
  Worklog,
} from '@prisma/client';
import { splitBillingCycles } from '../worklogs/contract-valuation';
import type { ReportOperationContext } from './report-operation-context';
import type { BillingReportItemDto } from './dto/report.dto';

const zone = 'America/Sao_Paulo';
const monthFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
});
const month = (date: Date) => monthFormat.format(date);
export function emptyBillingRow(
  organizationId: string,
  organizationName: string,
): BillingReportItemDto {
  return {
    organizationId,
    organizationName,
    billableMinutes: 0,
    nonBillableMinutes: 0,
    coveredMinutes: 0,
    excessMinutes: 0,
    totalValueCents: 0,
    unknownValuationCount: 0,
  };
}

type Segment = {
  cycleStart: string;
  minutes: number;
  amountCents: number | null;
  coveredMinutes: number;
  excessMinutes: number;
};
type Entry = Pick<
  Worklog,
  | 'valuationType'
  | 'billable'
  | 'startTime'
  | 'valueCents'
  | 'value'
  | 'minutes'
  | 'contractId'
>;
function entryLabel(log: Entry, segment?: Segment) {
  if (log.valuationType === 'GUARANTEE') return 'Garantia';
  if (log.valuationType === 'BONUS') return 'Bonificação';
  if (!log.billable) return 'Não faturável';
  if (log.valuationType === 'MANUAL') return 'Manual';
  if (segment?.excessMinutes) return 'Excedente';
  if (segment?.coveredMinutes) return 'Franquia';
  return 'Atendimento';
}

export function appendEntries(
  row: BillingReportItemDto,
  log: Entry,
  protocol: string,
  segments: Segment[],
) {
  const free =
    !log.billable ||
    log.valuationType === 'GUARANTEE' ||
    log.valuationType === 'BONUS';
  const items = segments.length ? segments : [undefined];
  let pending = false;
  for (const segment of items) {
    const recorded = segment
      ? segment.amountCents
      : (log.valueCents ??
        (log.value == null ? null : Math.round(log.value * 100)));
    const amount = free ? 0 : (recorded ?? null);
    if (amount === null) pending = true;
    row.totalValueCents += amount ?? 0;
    (row.entries ??= []).push({
      period: month(segment ? new Date(segment.cycleStart) : log.startTime),
      contract: log.contractId ?? '',
      source: protocol,
      kind: entryLabel(log, segment),
      minutes: segment?.minutes ?? log.minutes,
      amountCents: amount,
    });
  }
  if (pending) row.unknownValuationCount++;
}

type History = {
  lifecycleEvents: ContractLifecycleEvent[];
  terms: ContractTerm[];
};
function approvedDuring(
  events: ContractLifecycleEvent[],
  from: number,
  to: number,
) {
  return events.find(
    (event, i) =>
      event.active &&
      event.approved &&
      event.startsAt &&
      Math.max(from, +event.effectiveFrom, +event.startsAt) <
        Math.min(
          to,
          +(events[i + 1]?.effectiveFrom ?? Infinity),
          +(event.endsAt ?? Infinity),
        ),
  );
}
function charge(history: History, from: number, to: number) {
  const state = approvedDuring(history.lifecycleEvents, from, to);
  if (!state) return;
  const terms = history.terms.filter(
    (term, i) =>
      +term.effectiveFrom < to &&
      +(history.terms[i + 1]?.effectiveFrom ?? Infinity) > from,
  );
  const term = terms.find((t) => t.type === 'MONTHLY_HOURS');
  if (!term)
    return terms.some((t) => t.type === 'FIXED_PROJECT')
      ? 'Empreitada sem competência'
      : undefined;
  const changed = (item: { effectiveFrom: Date }) =>
    +item.effectiveFrom > from && +item.effectiveFrom < to;
  if (
    !state.startsAt ||
    +state.startsAt > from ||
    (state.endsAt && +state.endsAt < to) ||
    history.lifecycleEvents.some(changed) ||
    history.terms.some(changed)
  )
    return 'Mês parcial ou alteração';
  return term.monthlyFeeCents ?? 'Mensalidade sem valor';
}

function cycles(history: History, from: number, to: number) {
  const first = history.lifecycleEvents[0];
  if (!first) return [];
  const start = Math.max(+first.effectiveFrom, from);
  if (start >= to) return [];
  // Partir do início do mês civil inclui até uma vigência que começou no último minuto.
  const anchor = new Date(month(new Date(start)) + '-01T12:00:00Z');
  const beginning = splitBillingCycles(anchor, new Date(+anchor + 60000))[0]
    .cycleStart;
  return splitBillingCycles(new Date(beginning), new Date(to)).filter(
    (c) => Date.parse(c.cycleStart) >= from,
  );
}

export async function addCustomerCharges(
  ctx: ReportOperationContext,
  grouped: Map<string, BillingReportItemDto>,
  contractId: string | undefined,
  organizationId: string | undefined,
  from: number,
  to: number,
) {
  const contracts = await ctx.prisma.contract.findMany({
    where: {
      ...(contractId ? { id: contractId } : {}),
      ...(organizationId ? { organizationId } : {}),
    },
    select: {
      id: true,
      name: true,
      organizationId: true,
      organization: { select: { name: true, quarterlyBilling: true } },
      terms: { orderBy: { effectiveFrom: 'asc' } },
      lifecycleEvents: {
        orderBy: [{ effectiveFrom: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });
  const names = new Map(contracts.map((c) => [c.id, c]));
  for (const row of grouped.values()) {
    for (const entry of row.entries ?? []) {
      const contract = names.get(entry.contract);
      entry.contract = !entry.contract
        ? 'Sem contrato'
        : contract?.organizationId === row.organizationId
          ? contract.name || 'Contrato'
          : 'Contrato histórico';
    }
  }
  const now = new Date(month(new Date()) + '-15T12:00:00Z');
  const limit = Number.isFinite(to)
    ? to
    : Date.parse(splitBillingCycles(now, new Date(+now + 60000))[0].cycleEnd);
  for (const contract of contracts) {
    if (organizationId && contract.organizationId !== organizationId) continue;
    appendContract(grouped, contract, from, limit);
  }
  for (const row of grouped.values()) {
    if (!Number.isSafeInteger(row.totalValueCents))
      throw new BadRequestException('Valor fora do limite. Reduza o período.');
    row.entries?.sort(
      (a, b) =>
        a.period.localeCompare(b.period) ||
        a.contract.localeCompare(b.contract),
    );
  }
}

function appendContract(
  grouped: Map<string, BillingReportItemDto>,
  contract: History & {
    organizationId: string;
    name: string | null;
    organization: { name: string; quarterlyBilling: boolean };
  },
  from: number,
  limit: number,
) {
  const row =
    grouped.get(contract.organizationId) ??
    emptyBillingRow(contract.organizationId, contract.organization.name);
  row.quarterlyBilling = contract.organization.quarterlyBilling;
  row.monthlyFeeCents ??= 0;
  let projectListed = false;
  if (
    !contract.terms.some(
      (term) => term.type === 'MONTHLY_HOURS' || term.type === 'FIXED_PROJECT',
    )
  )
    return;
  for (const cycle of cycles(contract, from, limit)) {
    const start = Date.parse(cycle.cycleStart);
    const fee = charge(contract, start, Date.parse(cycle.cycleEnd));
    if (fee === undefined) continue;
    const project = fee === 'Empreitada sem competência';
    if (project && projectListed) continue;
    projectListed ||= project;
    const amount = typeof fee === 'number' ? fee : null;
    row.monthlyFeeCents += amount ?? 0;
    row.totalValueCents += amount ?? 0;
    (row.entries ??= []).push({
      period: project ? 'A definir' : month(new Date(start)),
      contract: contract.name || 'Contrato',
      kind: typeof fee === 'string' ? fee : 'Mensalidade',
      source: '',
      minutes: 0,
      amountCents: amount,
    });
    grouped.set(row.organizationId, row);
  }
}
