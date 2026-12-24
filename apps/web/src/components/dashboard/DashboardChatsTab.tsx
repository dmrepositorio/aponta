// Aba Chats do Painel: meus chats, todos os chats e as tabelas por departamento e por atendente
// (issue 670).
import {
  Clock,
  Hourglass,
  MessageSquare,
  MessageSquareDot,
  Users,
} from 'lucide-react';
import { ChatDirectory } from './ChatDirectory';
import { cn } from '../ds/utils';
import { ICON, KpiRow, TiFluxCard } from './DashboardCards';
import type { DashboardPanelProps, DashboardSummary } from './dashboardCommon';

const AGENT_STATUS: Record<string, { label: string; dot: string }> = {
  online: { label: 'Online', dot: 'bg-green-500' },
  busy: { label: 'Ocupado', dot: 'bg-yellow-600' },
  away: { label: 'Ausente', dot: 'bg-gray-400' },
  offline: { label: 'Offline', dot: 'bg-gray-500' },
};

export function DashboardChatsTab({
  summary,
  panelProps,
}: {
  summary: DashboardSummary;
  panelProps: DashboardPanelProps;
}) {
  return (
    <div className="space-y-5 chat-panel" {...panelProps('chats')}>
      <p className="text-sm text-gray-700">
        Os indicadores de chat ainda não estão disponíveis. Os zeros são
        provisórios e o traço indica que não há informação.
      </p>
      <div className="chat-summary grid gap-5">
        <ChatSummary title="Meus chats" counts={summary.myChats} />
        <ChatSummary
          title="Todos os chats"
          counts={summary.allChats}
          showTotal
        />
      </div>

      <ChatDirectory
        kind="departments"
        rows={summary.chatsByDepartment ?? []}
        nameOf={(dept) => dept.department}
        columns={[
          { label: 'Todos', numeric: true, read: (dept) => dept.total },
          {
            label: 'Em atendimento',
            numeric: true,
            read: (dept) => dept.inProgress,
          },
          {
            label: 'Fila de espera',
            numeric: true,
            read: (dept) => dept.waitingQueue,
          },
          {
            label: 'Aguardando resposta',
            numeric: true,
            read: (dept) => dept.waitingResponse,
          },
          {
            label: 'Média de espera',
            numeric: true,
            read: (dept) => dept.avgWait,
          },
          {
            label: 'Média de atendimento',
            numeric: true,
            read: (dept) => dept.avgService,
          },
        ]}
      />

      <ChatDirectory
        kind="agents"
        rows={summary.chatsByAgent ?? []}
        nameOf={(agent) => agent.name}
        groupOf={(agent) => agent.group}
        columns={[
          {
            label: 'Status',
            read: (agent) => {
              const status = agent.status
                ? AGENT_STATUS[agent.status]
                : undefined;
              return status ? (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn('w-2 h-2 rounded-full', status.dot)}
                  />
                  <span>{status.label}</span>
                </span>
              ) : (
                agent.status
              );
            },
          },
          {
            label: 'Em andamento',
            numeric: true,
            read: (agent) => agent.inProgress,
          },
          { label: 'Grupo de atendente', read: (agent) => agent.group },
        ]}
      />
    </div>
  );
}

function ChatSummary({
  title,
  counts,
  showTotal = false,
}: {
  title: string;
  counts: DashboardSummary['allChats'];
  showTotal?: boolean;
}) {
  return (
    <TiFluxCard title={title} className="min-w-0" bodyClassName="chat-kpis">
      <KpiRow
        items={[
          ...(showTotal
            ? [
                {
                  label: 'Todos',
                  value:
                    counts?.inProgress != null && counts.waitingResponse != null
                      ? counts.inProgress + counts.waitingResponse
                      : '—',
                  icon: <Users className={ICON} />,
                  colorClass: 'text-brand-600',
                },
              ]
            : []),
          {
            label: 'Em atendimento',
            value: counts?.inProgress ?? '—',
            icon: <MessageSquare className={ICON} />,
            colorClass: 'text-brand-600',
          },
          {
            label: 'Aguardando resposta',
            value: counts?.waitingResponse ?? '—',
            icon: <MessageSquareDot className={ICON} />,
            colorClass: 'text-yellow-800',
          },
          {
            label: 'Média de espera',
            value:
              counts?.avgWaitMinutes != null
                ? `${counts.avgWaitMinutes}m`
                : '—',
            icon: <Hourglass className={ICON} />,
            colorClass: 'text-gray-700',
          },
          {
            label: 'Média de atendimento',
            value:
              counts?.avgServiceMinutes != null
                ? `${counts.avgServiceMinutes}m`
                : '—',
            icon: <Clock className={ICON} />,
            colorClass: 'text-green-800',
          },
        ]}
      />
    </TiFluxCard>
  );
}
