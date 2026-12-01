import { ForbiddenException } from '@nestjs/common';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { WorkloadReportItemDto } from './dto/report.dto';
import {
  ReportOperationContext,
  reportTicketWhere,
} from './report-operation-context';
import { isOwnWorkloadOnly } from './report-access';

// Relatório de carga por atendente (#627: saiu do ReportsService sem mudar o texto).

export async function getWorkloadReport(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
  targetAgentId?: string,
): Promise<WorkloadReportItemDto[]> {
  const filterAgentId = (await isOwnWorkloadOnly(ctx, user))
    ? user.id
    : targetAgentId;

  const baseWhere = await reportTicketWhere(ctx, user);
  if (baseWhere.id === '00000000-0000-0000-0000-000000000000') {
    throw new ForbiddenException('Acesso negado aos relatórios');
  }

  const worklogs = await ctx.prisma.worklog.findMany({
    where: {
      voidedAt: null,
      ticket: baseWhere,
      ...(filterAgentId ? { authorId: filterAgentId } : {}),
    },
    include: { author: { select: { id: true, name: true } } },
  });

  const grouped = new Map<string, { name: string; minutes: number }>();
  for (const log of worklogs) {
    const g = grouped.get(log.authorId) || {
      name: log.author.name,
      minutes: 0,
    };
    g.minutes += log.minutes;
    grouped.set(log.authorId, g);
  }

  return Array.from(grouped.entries())
    .map(([agentId, data]) => ({
      agentId,
      agentName: data.name,
      totalMinutes: data.minutes,
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes);
}
