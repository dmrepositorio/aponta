// Aba Chats do Painel: meus chats, todos os chats e as tabelas por departamento e por atendente
// (issue 670).
import {
  Clock,
  Hourglass,
  MessageSquare,
  MessageSquareDot,
  Users,
} from 'lucide-react';
import { EzGridWrapper } from '../ds';
import { cn } from '../ds/utils';
import { EmptyState, ICON, KpiRow, Th, TiFluxCard } from './DashboardCards';
import type { DashboardPanelProps, DashboardSummary } from './dashboardCommon';

// O cartão já tem borda, mas não corta os cantos: o wrapper entra sem borda e
// mantém só os cantos de baixo arredondados (issue 702).
const CHATS_GRID_CLASS = 'border-0 rounded-t-none';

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
    <div className="space-y-5" {...panelProps('chats')}>
      <div className="flex flex-col md:flex-row gap-5">
        <TiFluxCard title="Meus chats" className="md:flex-1 min-w-0">
          <KpiRow
            items={[
              {
                label: 'Em atendimento',
                value: summary.myChats?.inProgress ?? 0,
                icon: <MessageSquare className={ICON} />,
                colorClass: 'text-brand-600',
              },
              {
                label: 'Aguardando resposta',
                value: summary.myChats?.waitingResponse ?? 0,
                icon: <MessageSquareDot className={ICON} />,
                colorClass: 'text-yellow-800',
              },
              {
                label: 'Média de espera',
                value:
                  summary.myChats?.avgWaitMinutes != null
                    ? `${summary.myChats.avgWaitMinutes}m`
                    : '—',
                icon: <Hourglass className={ICON} />,
                colorClass: 'text-gray-500',
              },
              {
                label: 'Média de atendimento',
                value:
                  summary.myChats?.avgServiceMinutes != null
                    ? `${summary.myChats.avgServiceMinutes}m`
                    : '—',
                icon: <Clock className={ICON} />,
                colorClass: 'text-green-600',
              },
            ]}
          />
        </TiFluxCard>

        <TiFluxCard title="Todos os chats" className="md:flex-1 min-w-0">
          <KpiRow
            items={[
              {
                label: 'Todos',
                value:
                  summary.allChats?.inProgress !== undefined
                    ? summary.allChats.inProgress +
                      (summary.allChats.waitingResponse ?? 0)
                    : summary.openCount,
                icon: <Users className={ICON} />,
                colorClass: 'text-brand-600',
              },
              {
                label: 'Em atendimento',
                value: summary.allChats?.inProgress ?? summary.openCount,
                icon: <MessageSquare className={ICON} />,
                colorClass: 'text-brand-600',
              },
              {
                label: 'Aguardando resposta',
                value: summary.allChats?.waitingResponse ?? 0,
                icon: <MessageSquareDot className={ICON} />,
                colorClass: 'text-yellow-800',
              },
              {
                label: 'Média de espera',
                value:
                  summary.allChats?.avgWaitMinutes != null
                    ? `${summary.allChats.avgWaitMinutes}m`
                    : '—',
                icon: <Hourglass className={ICON} />,
                colorClass: 'text-gray-500',
              },
              {
                label: 'Média de atendimento',
                value:
                  summary.allChats?.avgServiceMinutes != null
                    ? `${summary.allChats.avgServiceMinutes}m`
                    : '—',
                icon: <Clock className={ICON} />,
                colorClass: 'text-green-600',
              },
            ]}
          />
        </TiFluxCard>
      </div>

      <DashboardChatsByDepartmentCard summary={summary} />

      <DashboardChatsByAgentCard summary={summary} />
    </div>
  );
}

function DashboardChatsByDepartmentCard({
  summary,
}: {
  summary: DashboardSummary;
}) {
  return (
    <TiFluxCard title="Chats por departamentos" bodyClassName="p-0">
      {!summary.chatsByDepartment || summary.chatsByDepartment.length === 0 ? (
        <EmptyState />
      ) : (
        <EzGridWrapper
          tableLabel="Chats por departamentos"
          className={CHATS_GRID_CLASS}
          tableClassName="text-[13px]"
        >
          <thead>
            <tr className="bg-gray-80 border-y border-gray-100 text-gray-600">
              <Th>Departamento</Th>
              <Th numeric>Todos</Th>
              <Th numeric>Em atendimento</Th>
              <Th numeric>Fila de espera</Th>
              <Th numeric>Aguardando resposta</Th>
              <Th numeric>Média de espera</Th>
              <Th numeric>Média de atendimento</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {summary.chatsByDepartment.map((dept) => (
              <tr
                key={dept.department}
                className="hover:bg-gray-80 transition-colors"
              >
                <td className="py-3 px-4 font-semibold text-gray-900">
                  {dept.department}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                  {dept.total}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                  {dept.inProgress}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                  {dept.waitingQueue}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                  {dept.waitingResponse}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                  {dept.avgWait ?? '—'}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                  {dept.avgService ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </EzGridWrapper>
      )}
    </TiFluxCard>
  );
}

function DashboardChatsByAgentCard({ summary }: { summary: DashboardSummary }) {
  return (
    <TiFluxCard title="Chats por atendentes" bodyClassName="p-0">
      {!summary.chatsByAgent || summary.chatsByAgent.length === 0 ? (
        <EmptyState />
      ) : (
        <EzGridWrapper
          tableLabel="Chats por atendentes"
          className={CHATS_GRID_CLASS}
          tableClassName="text-[13px]"
        >
          <thead>
            <tr className="bg-gray-80 border-y border-gray-100 text-gray-600">
              <Th>Atendente</Th>
              <Th>Status</Th>
              <Th numeric>Em andamento</Th>
              <Th>Grupo de atendente</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {summary.chatsByAgent.map((ag) => {
              const status = ag.status ? AGENT_STATUS[ag.status] : undefined;
              return (
                <tr
                  key={ag.name}
                  className="hover:bg-gray-80 transition-colors"
                >
                  <td className="py-3 px-4 font-semibold text-gray-900">
                    {ag.name}
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full',
                          status?.dot ?? 'bg-gray-400',
                        )}
                      />
                      <span className="text-gray-700">
                        {status?.label ?? ag.status ?? '—'}
                      </span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-gray-700 tabular-nums">
                    {ag.inProgress}
                  </td>
                  <td className="py-3 px-4 text-gray-700">{ag.group}</td>
                </tr>
              );
            })}
          </tbody>
        </EzGridWrapper>
      )}
    </TiFluxCard>
  );
}
