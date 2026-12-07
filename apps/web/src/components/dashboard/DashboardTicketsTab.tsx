// Aba Tickets do Painel: resumo, prazos, avaliações, notificações, pizza, 30 dias e status (issue 670).
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  MessageSquare,
  MessageSquareDot,
  PauseCircle,
  Ticket,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import { EzLineChart, EzTabs, ezTabId, ezTabPanelId } from '../ds';
import { statusLabels } from '../tickets/TicketCard';
import {
  DeadlineRow,
  EmptyState,
  ICON,
  KpiRow,
  RatingCard,
  TiFluxCard,
} from './DashboardCards';
import {
  PIE_TABS_PREFIX,
  formatDateLabel,
  formatPercent,
  type DashboardPanelProps,
  type DashboardSummary,
  type PieGrouping,
} from './dashboardCommon';
import { NotificationsList } from './DashboardNotificationsList';
import { TicketsPieChart } from './DashboardPieChart';

export function DashboardTicketsTab({
  summary,
  panelProps,
  pieGrouping,
  setPieGrouping,
  pieData,
  trend30d,
  todayKey,
  byStatusTotal,
}: {
  summary: DashboardSummary;
  panelProps: DashboardPanelProps;
  pieGrouping: PieGrouping;
  setPieGrouping: (grouping: PieGrouping) => void;
  pieData: { name: string; count: number }[];
  trend30d: NonNullable<DashboardSummary['ticketsTrend30d']>;
  todayKey: string;
  byStatusTotal: number;
}) {
  return (
    <div className="flex flex-col gap-5" {...panelProps('tickets')}>
      <DashboardTicketSummaryCard summary={summary} />

      <div className="contents lg:flex lg:flex-row lg:gap-5">
        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-5">
          <TiFluxCard title="Prazos" className="order-1 lg:order-none">
            <div className="flex flex-col gap-5">
              <DeadlineRow
                name="Atendimento"
                data={summary.responseDeadlines}
              />
              <DeadlineRow name="Solução" data={summary.solutionDeadlines} />
            </div>
          </TiFluxCard>

          <div className="order-2 flex flex-col gap-5 sm:flex-row lg:order-none">
            <RatingCard
              title="Avaliação geral de tickets (30 dias)"
              rating={summary.csatGeneral30d}
              className="sm:flex-1 min-w-0"
            />
            <RatingCard
              title="Avaliação dos meus tickets (30 dias)"
              rating={summary.csatMine30d}
              className="sm:flex-1 min-w-0"
            />
          </div>

          <TiFluxCard
            title="Últimas notificações"
            className="order-5 lg:order-none"
          >
            <NotificationsList items={summary.recentNotifications} />
          </TiFluxCard>
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-5">
          <TiFluxCard
            title="Tickets em andamento"
            className="order-3 lg:order-none"
            tabs={
              <EzTabs
                tabs={[
                  { id: 'byAssignee', label: 'Por responsável' },
                  { id: 'byServiceDesk', label: 'Por mesa' },
                  { id: 'byOrganization', label: 'Por cliente' },
                  { id: 'byResource', label: 'Por tipo de recurso' },
                ]}
                activeTab={pieGrouping}
                onChange={(val) => setPieGrouping(val as PieGrouping)}
                variant="line"
                idPrefix={PIE_TABS_PREFIX}
              />
            }
          >
            <div
              role="tabpanel"
              id={ezTabPanelId(PIE_TABS_PREFIX, pieGrouping)}
              aria-labelledby={ezTabId(PIE_TABS_PREFIX, pieGrouping)}
            >
              <TicketsPieChart data={pieData} />
            </div>
          </TiFluxCard>

          <TiFluxCard
            title="Tickets nos últimos 30 dias"
            className="order-4 lg:order-none"
          >
            {trend30d.length === 0 ? (
              <EmptyState />
            ) : (
              <EzLineChart
                ariaLabel="Tickets criados, fechados e cancelados nos últimos 30 dias"
                series={[
                  {
                    name: 'Tickets criados',
                    color: 'brand-600',
                    values: trend30d.map((d) => d.created),
                  },
                  {
                    name: 'Tickets fechados',
                    color: 'green-600',
                    values: trend30d.map((d) => d.closed),
                  },
                  {
                    name: 'Tickets cancelados',
                    color: 'gray-500',
                    values: trend30d.map((d) => d.cancelled),
                  },
                ]}
                xLabels={trend30d.map((d) => formatDateLabel(d.date))}
                partialLast={trend30d[trend30d.length - 1].date === todayKey}
              />
            )}
          </TiFluxCard>
        </div>
      </div>

      <DashboardStatusCard summary={summary} byStatusTotal={byStatusTotal} />
    </div>
  );
}

function DashboardTicketSummaryCard({
  summary,
}: {
  summary: DashboardSummary;
}) {
  return (
    <TiFluxCard title="Resumo de tickets">
      <KpiRow
        layout="strip"
        items={[
          {
            label: 'Vencidos',
            value: summary.ticketSummary?.overdue ?? summary.slaBreachedCount,
            icon: <AlertTriangle className="w-6 h-6" />,
            colorClass: 'text-red-600',
            to: '/tickets?overdue=true',
            emphasis: true,
          },
          {
            label: 'Não atendidos',
            value: summary.ticketSummary?.unattended ?? 0,
            icon: <MessageSquareDot className={ICON} />,
            colorClass: 'text-yellow-800',
            to: '/tickets?unassigned=true',
          },
          {
            label: 'Sem resposta',
            value: summary.unansweredTickets?.total ?? 0,
            icon: <MessageSquare className={ICON} />,
            colorClass: 'text-gray-500',
          },
          {
            label: 'Meus sem resposta',
            value: summary.unansweredTickets?.mine ?? 0,
            icon: <UserCircle2 className={ICON} />,
            colorClass: 'text-gray-500',
          },
          {
            label: 'Meus',
            value: summary.ticketSummary?.mine ?? 0,
            icon: <UserCheck className={ICON} />,
            colorClass: 'text-brand-600',
            to: '/tickets?mine=true',
          },
          {
            label: 'Todos',
            value:
              summary.ticketSummary?.total ??
              summary.openCount + summary.closedCount,
            icon: <Ticket className={ICON} />,
            colorClass: 'text-brand-600',
            to: '/tickets',
          },
          {
            label: 'Em andamento',
            value:
              summary.ticketSummary?.inProgress ??
              summary.byStatus?.IN_PROGRESS ??
              0,
            icon: <Activity className={ICON} />,
            colorClass: 'text-green-600',
            to: '/tickets?status=IN_PROGRESS',
          },
          {
            label: 'Pausados',
            value: summary.ticketSummary?.paused ?? 0,
            icon: <PauseCircle className={ICON} />,
            colorClass: 'text-gray-500',
            to: '/tickets?paused=true',
          },
        ]}
      />
    </TiFluxCard>
  );
}

function DashboardStatusCard({
  summary,
  byStatusTotal,
}: {
  summary: DashboardSummary;
  byStatusTotal: number;
}) {
  return (
    <TiFluxCard title="Chamados abertos por status" className="order-6">
      {Object.keys(summary.byStatus).length === 0 ? (
        <EmptyState label="Nenhum chamado aberto no momento." />
      ) : (
        <ul className="divide-y divide-gray-100">
          {Object.entries(summary.byStatus).map(([status, count]) => (
            <li key={status}>
              <Link
                to={`/tickets?status=${status}`}
                className="flex items-center justify-between gap-3 rounded-md py-2.5 text-sm transition-colors hover:bg-gray-80 ez-focus"
              >
                <span className="text-gray-700 font-medium">
                  {(statusLabels as Record<string, string>)[status] ?? status}
                </span>
                <span className="font-bold text-gray-900 tabular-nums">
                  {count}
                  <span className="ml-2 font-normal text-gray-600">
                    {formatPercent(count / byStatusTotal)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </TiFluxCard>
  );
}
