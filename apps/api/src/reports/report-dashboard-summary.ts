import { ForbiddenException } from '@nestjs/common';
import { TicketStatus } from '@prisma/client';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { SLA_PAUSE_STATUSES } from '../service-desks/desk-policy';
import { DashboardSummaryDto } from './dto/report.dto';
import { getSlaStatus } from '../scheduling/sla-status';
import {
  ReportOperationContext,
  reportTicketWhere,
} from './report-operation-context';
import {
  CLOSED_STATUSES,
  buildTicketsTrend30d,
  loadMonthlyHours,
  loadOperationalDesksAndAgents,
  buildChatPlaceholders,
  loadAppointmentSummaries,
} from './report-dashboard-panels';

// Resumo do dashboard (#627: saiu do getSummary do ReportsService sem mudar o texto). O laço
// de chamados e o objeto devolvido ficam aqui; os blocos independentes estão em
// report-dashboard-panels.ts.
export async function getDashboardSummary(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
): Promise<DashboardSummaryDto> {
  const baseWhere = await reportTicketWhere(ctx, user);
  if (baseWhere.id === '00000000-0000-0000-0000-000000000000') {
    throw new ForbiddenException('Acesso negado ao dashboard');
  }

  const tickets = await ctx.prisma.ticket.findMany({
    where: baseWhere,
    select: {
      id: true,
      protocol: true,
      title: true,
      status: true,
      priority: true,
      createdAt: true,
      updatedAt: true,
      responseDeadline: true,
      resolveDeadline: true,
      slaAccumulatedPauseTime: true,
      slaPausedAt: true,
      agentId: true,
      agent: { select: { id: true, name: true } },
      serviceDeskId: true,
      serviceDesk: { select: { id: true, name: true } },
      requester: {
        select: {
          id: true,
          name: true,
          organization: { select: { id: true, name: true } },
        },
      },
      csatScore: true,
      comments: {
        select: { id: true, authorId: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  const now = new Date();
  const byStatus: Record<string, number> = {};
  let openCount = 0;
  let closedCount = 0;
  let slaBreachedCount = 0;
  let resolutionMinutesSum = 0;
  let resolutionCount = 0;

  const ticketSummary = {
    total: tickets.length,
    mine: 0,
    unattended: 0,
    inProgress: 0,
    paused: 0,
    overdue: 0,
  };

  const responseDeadlines = { total: 0, today: 0, tomorrow: 0, later: 0 };
  const solutionDeadlines = { total: 0, today: 0, tomorrow: 0, later: 0 };
  const unansweredTickets = { total: 0, mine: 0 };

  let csatGeneralSum = 0;
  let csatGeneralCount = 0;
  let csatGeneralSatisfied = 0;

  let csatMineSum = 0;
  let csatMineCount = 0;
  let csatMineSatisfied = 0;

  const assigneeCounts = new Map<string, number>();
  const serviceDeskCounts = new Map<string, number>();
  const orgCounts = new Map<string, number>();
  const resourceCounts = new Map<string, number>();

  const nowStartOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const oneDayMs = 86400000;
  const tomorrowStart = nowStartOfDay + oneDayMs;
  const afterTomorrowStart = nowStartOfDay + 2 * oneDayMs;
  // Calendar week (Sunday-start) containing "now", used to bucket real
  // Appointment rows below — kept simple and consistent rather than
  // trying to infer a locale-specific first-day-of-week.
  const weekStart = nowStartOfDay - now.getDay() * oneDayMs;
  const weekEnd = weekStart + 7 * oneDayMs;

  const classifyDeadline = (deadline: Date | null | undefined) => {
    if (!deadline) return null;
    const t = new Date(deadline).getTime();
    if (t < tomorrowStart) return 'today';
    if (t < afterTomorrowStart) return 'tomorrow';
    return 'later';
  };

  for (const ticket of tickets) {
    const isClosed = CLOSED_STATUSES.includes(ticket.status);
    const isMine = ticket.agentId === user.id;

    if (isMine) {
      ticketSummary.mine += 1;
    }

    if (ticket.csatScore !== null && ticket.csatScore !== undefined) {
      csatGeneralSum += ticket.csatScore;
      csatGeneralCount += 1;
      if (ticket.csatScore >= 4) csatGeneralSatisfied += 1;

      if (isMine) {
        csatMineSum += ticket.csatScore;
        csatMineCount += 1;
        if (ticket.csatScore >= 4) csatMineSatisfied += 1;
      }
    }

    if (isClosed) {
      closedCount += 1;
      if (ticket.updatedAt && ticket.createdAt) {
        resolutionMinutesSum +=
          (new Date(ticket.updatedAt).getTime() -
            new Date(ticket.createdAt).getTime()) /
          60000;
        resolutionCount += 1;
      }
    } else {
      openCount += 1;
      byStatus[ticket.status] = (byStatus[ticket.status] ?? 0) + 1;

      if (!ticket.agentId) {
        ticketSummary.unattended += 1;
      }

      if (ticket.status === TicketStatus.IN_PROGRESS) {
        ticketSummary.inProgress += 1;
      }

      if (SLA_PAUSE_STATUSES.includes(ticket.status)) {
        ticketSummary.paused += 1;
      }

      // SLA Check
      if (ticket.createdAt) {
        const responseStatus = getSlaStatus(
          ticket.createdAt,
          ticket.responseDeadline,
          now,
          ticket.slaAccumulatedPauseTime ?? 0,
          ticket.slaPausedAt,
        );
        const resolveStatus = getSlaStatus(
          ticket.createdAt,
          ticket.resolveDeadline,
          now,
          ticket.slaAccumulatedPauseTime ?? 0,
          ticket.slaPausedAt,
        );
        if (responseStatus === 'BREACHED' || resolveStatus === 'BREACHED') {
          slaBreachedCount += 1;
          ticketSummary.overdue += 1;
        }
      }

      // Deadlines breakdown
      if (ticket.responseDeadline) {
        responseDeadlines.total += 1;
        const bucket = classifyDeadline(ticket.responseDeadline);
        if (bucket === 'today') responseDeadlines.today += 1;
        else if (bucket === 'tomorrow') responseDeadlines.tomorrow += 1;
        else if (bucket === 'later') responseDeadlines.later += 1;
      }

      if (ticket.resolveDeadline) {
        solutionDeadlines.total += 1;
        const bucket = classifyDeadline(ticket.resolveDeadline);
        if (bucket === 'today') solutionDeadlines.today += 1;
        else if (bucket === 'tomorrow') solutionDeadlines.tomorrow += 1;
        else if (bucket === 'later') solutionDeadlines.later += 1;
      }

      // Unanswered: either OPEN or no comments
      const hasComments = ticket.comments && ticket.comments.length > 0;
      if (ticket.status === TicketStatus.OPEN || !hasComments) {
        unansweredTickets.total += 1;
        if (isMine) unansweredTickets.mine += 1;
      }

      // In-progress breakdown grouping
      const assigneeName = ticket.agent?.name || 'Não atribuído';
      assigneeCounts.set(
        assigneeName,
        (assigneeCounts.get(assigneeName) || 0) + 1,
      );

      const deskName = ticket.serviceDesk?.name || 'Geral';
      serviceDeskCounts.set(
        deskName,
        (serviceDeskCounts.get(deskName) || 0) + 1,
      );

      const clientName =
        ticket.requester?.organization?.name || 'Sem Organização';
      orgCounts.set(clientName, (orgCounts.get(clientName) || 0) + 1);

      const priorityLabel = ticket.priority || 'MEDIUM';
      resourceCounts.set(
        priorityLabel,
        (resourceCounts.get(priorityLabel) || 0) + 1,
      );
    }
  }

  const ticketsTrend30d = buildTicketsTrend30d(
    tickets,
    nowStartOfDay,
    oneDayMs,
  );

  const {
    startOfMonth,
    endOfMonth,
    targetHoursTotal,
    loggedHoursTotal,
    remainingHoursTotal,
    dailyHours,
  } = await loadMonthlyHours(ctx, user, now);

  const { serviceDesksList, agentsList } =
    await loadOperationalDesksAndAgents(ctx);

  // Recent notifications from recent tickets
  const recentNotifications = [...tickets]
    .sort(
      (a, b) =>
        new Date(b.updatedAt || 0).getTime() -
        new Date(a.updatedAt || 0).getTime(),
    )
    .slice(0, 5)
    .map((t) => ({
      id: t.id || t.protocol || Math.random().toString(),
      protocol: t.protocol || 'CH-000',
      title: t.title || 'Chamado',
      message: `Status: ${t.status || 'OPEN'}`,
      createdAt: (t.updatedAt || now).toISOString(),
      userName: t.agent?.name || t.requester?.name || 'Sistema',
    }));

  const { chatsByDepartment, chatsByAgent } = buildChatPlaceholders(
    serviceDesksList,
    agentsList,
  );

  const { myAppointments, allAppointments } = await loadAppointmentSummaries(
    ctx,
    user,
    {
      nowStartOfDay,
      tomorrowStart,
      weekStart,
      weekEnd,
      startOfMonth,
      endOfMonth,
    },
  );

  return {
    openCount,
    closedCount,
    slaBreachedCount,
    avgResolutionMinutes:
      resolutionCount > 0
        ? Math.round(resolutionMinutesSum / resolutionCount)
        : null,
    byStatus,
    ticketSummary,
    responseDeadlines,
    solutionDeadlines,
    unansweredTickets,
    csatGeneral30d: {
      avg:
        csatGeneralCount > 0
          ? Math.round((csatGeneralSum / csatGeneralCount) * 10) / 10
          : null,
      count: csatGeneralCount,
      satisfactionRate:
        csatGeneralCount > 0
          ? Math.round((csatGeneralSatisfied / csatGeneralCount) * 100)
          : null,
    },
    csatMine30d: {
      avg:
        csatMineCount > 0
          ? Math.round((csatMineSum / csatMineCount) * 10) / 10
          : null,
      count: csatMineCount,
      satisfactionRate:
        csatMineCount > 0
          ? Math.round((csatMineSatisfied / csatMineCount) * 100)
          : null,
    },
    recentNotifications,
    inProgressBreakdown: {
      byAssignee: Array.from(assigneeCounts.entries()).map(([name, count]) => ({
        name,
        count,
      })),
      byServiceDesk: Array.from(serviceDeskCounts.entries()).map(
        ([name, count]) => ({ name, count }),
      ),
      byOrganization: Array.from(orgCounts.entries()).map(([name, count]) => ({
        name,
        count,
      })),
      byResource: Array.from(resourceCounts.entries()).map(([name, count]) => ({
        name,
        count,
      })),
    },
    monthlyHours: {
      targetHoursTotal,
      loggedHoursTotal,
      remainingHoursTotal,
      days: dailyHours,
    },
    myChats: {
      inProgress: 0,
      waitingResponse: 0,
      avgWaitMinutes: null,
      avgServiceMinutes: null,
    },
    allChats: {
      inProgress: 0,
      waitingResponse: 0,
      avgWaitMinutes: null,
      avgServiceMinutes: null,
    },
    chatsByDepartment,
    chatsByAgent,
    ticketsTrend30d,
    myAppointments,
    allAppointments,
  };
}
