import { TicketStatus } from '@prisma/client';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { TenantHelper } from '../core/security/tenant.helper';
import { ReportOperationContext } from './report-operation-context';
import { agentsListWhere } from './report-access';

// Blocos do dashboard que não dependem do laço de chamados (#627: saíram do getSummary do
// ReportsService sem mudar o texto; getDashboardSummary os chama na mesma ordem de antes,
// então as consultas ao banco continuam na mesma sequência).

export const CLOSED_STATUSES: TicketStatus[] = [
  TicketStatus.RESOLVED,
  TicketStatus.CLOSED,
];

// Tickets created/closed per day, trailing 30 days (reuses the tickets already
// loaded above — no extra query). There is no CANCELLED TicketStatus in the
// schema today, so that series is always 0 until one is introduced; it stays
// in the shape so the frontend can render it the moment it exists.
export function buildTicketsTrend30d(
  tickets: { createdAt: Date; updatedAt: Date; status: TicketStatus }[],
  nowStartOfDay: number,
  oneDayMs: number,
) {
  const dateKey = (d: Date) => {
    const local = new Date(d);
    return `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
  };
  const trendDays = 30;
  const trendMap = new Map<
    string,
    { created: number; closed: number; cancelled: number }
  >();
  for (let i = trendDays - 1; i >= 0; i -= 1) {
    const d = new Date(nowStartOfDay - i * oneDayMs);
    trendMap.set(dateKey(d), { created: 0, closed: 0, cancelled: 0 });
  }
  for (const ticket of tickets) {
    if (ticket.createdAt) {
      const entry = trendMap.get(dateKey(new Date(ticket.createdAt)));
      if (entry) entry.created += 1;
    }
    if (CLOSED_STATUSES.includes(ticket.status) && ticket.updatedAt) {
      const entry = trendMap.get(dateKey(new Date(ticket.updatedAt)));
      if (entry) entry.closed += 1;
    }
  }
  const ticketsTrend30d = Array.from(trendMap.entries()).map(
    ([date, counts]) => ({
      date,
      ...counts,
    }),
  );
  return ticketsTrend30d;
}

// Monthly hours for the user
export async function loadMonthlyHours(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
  now: Date,
) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOfMonth = new Date(year, month, 1);
  const endOfMonth = new Date(year, month + 1, 0, 23, 59, 59, 999);

  let userWorklogs: any[] = [];
  if (ctx.prisma.worklog?.findMany) {
    try {
      userWorklogs = await ctx.prisma.worklog.findMany({
        where: {
          authorId: user.id,
          voidedAt: null,
          createdAt: { gte: startOfMonth, lte: endOfMonth },
        },
      });
    } catch {
      userWorklogs = [];
    }
  }

  const worklogsByDay = new Map<number, number>();
  for (const wl of userWorklogs) {
    if (wl.createdAt) {
      const d = new Date(wl.createdAt).getDate();
      worklogsByDay.set(d, (worklogsByDay.get(d) || 0) + (wl.minutes || 0));
    }
  }

  const dailyHours = [];
  let loggedMinutesTotal = 0;
  let targetHoursTotal = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d);
    const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
    const targetHours = isWeekend ? 0 : 8;
    targetHoursTotal += targetHours;

    const mins = worklogsByDay.get(d) || 0;
    loggedMinutesTotal += mins;
    const loggedHours = Math.round((mins / 60) * 10) / 10;
    const remainingHours = Math.max(
      0,
      Math.round((targetHours - loggedHours) * 10) / 10,
    );

    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    dailyHours.push({
      day: d,
      date: dateStr,
      targetHours,
      loggedHours,
      remainingHours,
    });
  }

  const loggedHoursTotal = Math.round((loggedMinutesTotal / 60) * 10) / 10;
  const remainingHoursTotal = Math.max(0, targetHoursTotal - loggedHoursTotal);
  return {
    startOfMonth,
    endOfMonth,
    targetHoursTotal,
    loggedHoursTotal,
    remainingHoursTotal,
    dailyHours,
  };
}

// Operational Desks & Agents
export async function loadOperationalDesksAndAgents(
  ctx: ReportOperationContext,
) {
  let serviceDesksList: any[] = [];
  if (ctx.prisma.serviceDesk?.findMany) {
    try {
      serviceDesksList = await ctx.prisma.serviceDesk.findMany({
        select: { id: true, name: true },
        take: 10,
      });
    } catch {
      serviceDesksList = [];
    }
  }

  let agentsList: any[] = [];
  if (ctx.prisma.user?.findMany) {
    try {
      agentsList = await ctx.prisma.user.findMany({
        where: agentsListWhere(ctx),
        select: {
          id: true,
          name: true,
          agentGroups: { select: { name: true } },
        },
        take: 10,
      });
    } catch {
      agentsList = [];
    }
  }
  return { serviceDesksList, agentsList };
}

// The chat/messaging module has no real backend yet (see issue thread),
// so department/agent NAMES come from real data when available, but
// every interaction metric is honestly 0/null rather than invented —
// no more fabricated fallback rows when there are no desks/agents.
export function buildChatPlaceholders(
  serviceDesksList: { name: string }[],
  agentsList: { name: string; agentGroups?: { name: string }[] }[],
) {
  const chatsByDepartment = serviceDesksList.map((d) => ({
    department: d.name,
    total: 0,
    inProgress: 0,
    waitingQueue: 0,
    waitingResponse: 0,
    avgWait: null,
    avgService: null,
  }));

  const chatsByAgent = agentsList.map((a) => ({
    name: a.name,
    status: null,
    inProgress: 0,
    group: a.agentGroups?.[0]?.name || 'Equipe de Atendimento',
  }));
  return { chatsByDepartment, chatsByAgent };
}

// Limites do dia, da semana e do mês calculados uma vez em getDashboardSummary, para a
// contagem de compromissos usar o mesmo "agora" que o resto do painel.
export type DashboardCalendarWindow = {
  nowStartOfDay: number;
  tomorrowStart: number;
  weekStart: number;
  weekEnd: number;
  startOfMonth: Date;
  endOfMonth: Date;
};

// Compromissos (Agenda module) ARE real and already shipped — source
// myAppointments/allAppointments from the Appointment table instead of
// the hardcoded constants this replaces. "my" is always scoped to the
// current user; "all" reuses the same role-based visibility AgendaService
// applies (TenantHelper.getAppointmentWhere).
export async function loadAppointmentSummaries(
  ctx: ReportOperationContext,
  user: CurrentUserPayload,
  calendarWindow: DashboardCalendarWindow,
) {
  const {
    nowStartOfDay,
    tomorrowStart,
    weekStart,
    weekEnd,
    startOfMonth,
    endOfMonth,
  } = calendarWindow;
  const appointmentWhere = ctx.scope
    ? await ctx.scope.appointmentWhere(user)
    : TenantHelper.getAppointmentWhere(user);
  let myAppointmentRows: { startTime: Date }[] = [];
  let allAppointmentRows: { startTime: Date }[] = [];
  if (ctx.prisma.appointment?.findMany) {
    try {
      const [mine, all] = await Promise.all([
        ctx.prisma.appointment.findMany({
          where: { userId: user.id },
          select: { startTime: true },
        }),
        ctx.prisma.appointment.findMany({
          where: appointmentWhere,
          select: { startTime: true },
        }),
      ]);
      myAppointmentRows = mine;
      allAppointmentRows = all;
    } catch {
      myAppointmentRows = [];
      allAppointmentRows = [];
    }
  }

  const summarizeAppointments = (rows: { startTime: Date }[]) => {
    let today = 0;
    let week = 0;
    let month = 0;
    for (const row of rows) {
      const t = new Date(row.startTime).getTime();
      if (t >= nowStartOfDay && t < tomorrowStart) today += 1;
      if (t >= weekStart && t < weekEnd) week += 1;
      if (t >= startOfMonth.getTime() && t <= endOfMonth.getTime()) month += 1;
    }
    return { total: rows.length, today, week, month };
  };
  return {
    myAppointments: summarizeAppointments(myAppointmentRows),
    allAppointments: summarizeAppointments(allAppointmentRows),
  };
}
