import { ContractAccess } from '../contracts/contract-access';
import {
  addCustomerCharges,
  appendEntries,
  emptyBillingRow,
} from './customer-billing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { BillingFilterDto } from './dto/billing-filter.dto';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { BillingReportItemDto } from './dto/report.dto';
import {
  ReportOperationContext,
  reportTicketWhere,
} from './report-operation-context';
import { resolveBillingScope } from './report-access';

// Extrato de faturamento por organização (#627: saiu do ReportsService sem mudar o texto).

export async function getBillingReport(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
  filters: BillingFilterDto = {},
): Promise<BillingReportItemDto[]> {
  const organizationScoped = await resolveBillingScope(ctx, user);
  if (!(await ctx.permissions.canViewTicketValues(user.id))) {
    throw new ForbiddenException(
      'Valores de tickets exigem a permissão VIEW_TICKET_VALUES',
    );
  }

  const baseWhere = await reportTicketWhere(ctx, user);
  if (baseWhere.id === '00000000-0000-0000-0000-000000000000') {
    throw new ForbiddenException('Restrição organizacional');
  }

  const from = filters.startDate ? Date.parse(filters.startDate) : -Infinity;
  const to = filters.endDate ? Date.parse(filters.endDate) : Infinity;
  if (Number.isNaN(from) || Number.isNaN(to) || from >= to) {
    throw new BadRequestException('Período de ciclos inválido');
  }
  const requested = filters.view === 'customer';
  const consolidated =
    requested &&
    (await new ContractAccess(ctx.flags, ctx.permissions).canViewFinancials(
      user,
    ));
  const worklogs = await ctx.prisma.worklog.findMany({
    where: {
      ticket: baseWhere,
      voidedAt: null,
      ...(filters.contractId ? { contractId: filters.contractId } : {}),
    },
    include: {
      ticket: { include: { requester: { include: { organization: true } } } },
    },
  });

  const grouped = new Map<string, BillingReportItemDto>();
  for (const log of worklogs) {
    const org = log.ticket.requester.organization;
    const snapshot = log.valuationSnapshot as {
      organizationId?: string | null;
      organizationName?: string | null;
      segments?: Array<{
        cycleStart: string;
        cycleEnd: string;
        minutes: number;
        coveredMinutes: number;
        excessMinutes: number;
        amountCents: number | null;
      }>;
    } | null;
    const hasHistoricalOrganization =
      snapshot != null &&
      Object.prototype.hasOwnProperty.call(snapshot, 'organizationId');
    const orgId =
      (hasHistoricalOrganization ? snapshot.organizationId : org?.id) ||
      'SEM_EMPRESA';
    // Historical ownership must never leak after a requester moves organization.
    if (organizationScoped && orgId !== user.organizationId) continue;
    const orgName =
      (hasHistoricalOrganization ? snapshot.organizationName : org?.name) ||
      'Cliente Sem Organização Vinculada';
    const hasPeriod = Boolean(filters.startDate || filters.endDate);
    // A cycle is selected by its start, preserving the recorded amount in full.
    // Logs without segments use their execution start instead (legacy/manual/guarantee).
    const allSegments = Array.isArray(snapshot?.segments)
      ? snapshot.segments
      : [];
    const segments = allSegments.filter((segment) => {
      const start = Date.parse(segment.cycleStart);
      return !hasPeriod || (start >= from && start < to);
    });
    if (
      hasPeriod &&
      (allSegments.length
        ? segments.length === 0
        : !(
            new Date(log.startTime).getTime() >= from &&
            new Date(log.startTime).getTime() < to
          ))
    )
      continue;
    const minutes = allSegments.length
      ? segments.reduce((sum, segment) => sum + segment.minutes, 0)
      : log.minutes;
    const g = grouped.get(orgId) ?? emptyBillingRow(orgId, orgName);
    if (log.billable) g.billableMinutes += minutes;
    else g.nonBillableMinutes += minutes;
    g.coveredMinutes += segments.reduce(
      (sum, segment) => sum + segment.coveredMinutes,
      0,
    );
    g.excessMinutes += segments.reduce(
      (sum, segment) => sum + segment.excessMinutes,
      0,
    );
    if (consolidated) {
      if (orgId === org?.id) g.quarterlyBilling = org?.quarterlyBilling;
      appendEntries(g, log, log.ticket.protocol, segments);
    } else if (allSegments.length) {
      g.totalValueCents += segments.reduce(
        (sum, segment) => sum + (segment.amountCents ?? 0),
        0,
      );
      if (segments.some((segment) => segment.amountCents == null))
        g.unknownValuationCount++;
    } else if (log.valueCents != null) {
      g.totalValueCents += log.valueCents;
    } else if (log.value != null) {
      // Preserve a legacy recorded amount; this converts representation only.
      g.totalValueCents += Math.round(log.value * 100);
    } else {
      g.unknownValuationCount++;
    }
    if (requested && !consolidated) g.chargesHidden = true;
    grouped.set(orgId, g);
  }

  if (consolidated) {
    await addCustomerCharges(
      ctx,
      grouped,
      filters.contractId,
      organizationScoped ? (user.organizationId ?? undefined) : undefined,
      from,
      to,
    );
  }
  return Array.from(grouped.values()).sort(
    (a, b) => b.billableMinutes - a.billableMinutes,
  );
}
