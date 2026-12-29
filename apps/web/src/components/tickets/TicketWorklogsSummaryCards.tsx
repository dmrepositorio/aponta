// Os indicadores do topo dos apontamentos (issue 674).
import { Car, Clock, Headphones, ListOrdered } from 'lucide-react';
import type { Worklog } from '../../hooks/useWorklogs';
import { formatDurationBadge } from './ticketWorklogsFormat';

export function TicketWorklogsSummaryCards({
  uniqueAgentsCount,
  totalMinutes,
  worklogs,
}: {
  uniqueAgentsCount: number;
  totalMinutes?: number;
  worklogs: Worklog[];
}) {
  const compact = totalMinutes === undefined;
  const itemStyle = compact
    ? 'flex items-center gap-2'
    : 'p-4 rounded-control bg-surface border border-gray-200 shadow-xs flex flex-col justify-between';
  const valueStyle = compact
    ? 'text-sm font-semibold text-gray-900 [&>svg]:hidden'
    : 'flex items-center gap-2 mt-2 text-[22px] font-bold text-gray-900';
  return (
    <div
      className={
        compact
          ? 'flex flex-wrap items-center gap-x-6 gap-y-2'
          : 'grid grid-cols-2 md:grid-cols-4 gap-4'
      }
    >
      <div className={itemStyle}>
        <span className="text-[12px] font-medium text-gray-500">
          Atendentes
        </span>
        <div className={valueStyle}>
          <Headphones className="w-5 h-5 text-gray-400" />
          <span>{uniqueAgentsCount}</span>
        </div>
      </div>

      {totalMinutes !== undefined && (
        <div className={itemStyle}>
          <span className="text-[12px] font-medium text-gray-500">Horas</span>
          <div className={valueStyle}>
            <Clock className="w-5 h-5 text-gray-400" />
            <span>{formatDurationBadge(totalMinutes)}</span>
          </div>
        </div>
      )}
      <div className={itemStyle}>
        <span className="text-[12px] font-medium text-gray-500">
          Apontamentos
        </span>
        <div className={valueStyle}>
          <ListOrdered className="w-5 h-5 text-gray-400" />
          <span>{worklogs.length}</span>
        </div>
      </div>

      <div className={itemStyle}>
        <span className="text-[12px] font-medium text-gray-500">
          Deslocamentos
        </span>
        <div className={valueStyle}>
          <Car className="w-5 h-5 text-gray-400" />
          <span>0</span>
        </div>
      </div>
    </div>
  );
}
