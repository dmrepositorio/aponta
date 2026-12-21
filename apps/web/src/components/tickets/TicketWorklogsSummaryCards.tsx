// Os 4 indicadores do topo dos apontamentos (issue 674).
import { Car, Clock, Headphones, ListOrdered } from 'lucide-react';
import type { Worklog } from '../../hooks/useWorklogs';
import { formatDurationBadge } from './ticketWorklogsFormat';

export function TicketWorklogsSummaryCards({
  uniqueAgentsCount,
  totalMinutes,
  worklogs,
}: {
  uniqueAgentsCount: number;
  totalMinutes: number;
  worklogs: Worklog[];
}) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div className="p-4 rounded-control bg-surface border border-gray-200 shadow-xs flex flex-col justify-between">
        <span className="text-[12px] font-medium text-gray-500">
          Atendentes
        </span>
        <div className="flex items-center gap-2 mt-2 text-[22px] font-bold text-gray-900">
          <Headphones className="w-5 h-5 text-gray-400" />
          <span>{uniqueAgentsCount}</span>
        </div>
      </div>

      <div className="p-4 rounded-control bg-surface border border-gray-200 shadow-xs flex flex-col justify-between">
        <span className="text-[12px] font-medium text-gray-500">Horas</span>
        <div className="flex items-center gap-2 mt-2 text-[22px] font-bold text-gray-900">
          <Clock className="w-5 h-5 text-gray-400" />
          <span>{formatDurationBadge(totalMinutes)}</span>
        </div>
      </div>

      <div className="p-4 rounded-control bg-surface border border-gray-200 shadow-xs flex flex-col justify-between">
        <span className="text-[12px] font-medium text-gray-500">
          Apontamentos
        </span>
        <div className="flex items-center gap-2 mt-2 text-[22px] font-bold text-gray-900">
          <ListOrdered className="w-5 h-5 text-gray-400" />
          <span>{worklogs.length}</span>
        </div>
      </div>

      <div className="p-4 rounded-control bg-surface border border-gray-200 shadow-xs flex flex-col justify-between">
        <span className="text-[12px] font-medium text-gray-500">
          Deslocamentos
        </span>
        <div className="flex items-center gap-2 mt-2 text-[22px] font-bold text-gray-900">
          <Car className="w-5 h-5 text-gray-400" />
          <span>0</span>
        </div>
      </div>
    </div>
  );
}
