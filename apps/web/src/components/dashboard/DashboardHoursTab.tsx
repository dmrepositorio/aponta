// Aba Horas do Painel: horas apontadas, meta e o gráfico da semana (issue 670).
import { Clock, UserCheck } from 'lucide-react';
import { EzLineChart, EzProgressBar } from '../ds';
import { EmptyState, ICON, TiFluxCard } from './DashboardCards';
import {
  formatDateLabel,
  formatHoursAsClock,
  type DashboardPanelProps,
  type DashboardSummary,
} from './dashboardCommon';

export function DashboardHoursTab({
  panelProps,
  yesterdayHours,
  todayHours,
  hoursLoggedTotal,
  hoursRemainingTotal,
  hoursTargetTotal,
  weekDays,
  todayKey,
}: {
  panelProps: DashboardPanelProps;
  yesterdayHours: number;
  todayHours: number;
  hoursLoggedTotal: number;
  hoursRemainingTotal: number;
  hoursTargetTotal: number;
  weekDays: NonNullable<DashboardSummary['monthlyHours']>['days'];
  todayKey: string;
}) {
  return (
    <div className="max-w-4xl" {...panelProps('horas')}>
      <TiFluxCard title="Minhas horas apontadas">
        <div className="mb-5 flex flex-wrap items-baseline gap-x-8 gap-y-2">
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="font-medium text-gray-500">Ontem</span>
            <strong className="flex items-center gap-1.5 text-[19px] font-bold tabular-nums text-brand-600">
              <UserCheck className={ICON} />
              {formatHoursAsClock(yesterdayHours)}
            </strong>
          </div>
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="font-medium text-gray-500">Hoje</span>
            <strong className="flex items-center gap-1.5 text-[19px] font-bold tabular-nums text-yellow-800">
              <Clock className={ICON} />
              {formatHoursAsClock(todayHours)}
            </strong>
          </div>
          <div className="flex items-baseline gap-1.5 text-[13px] text-gray-500">
            <span>Apontadas</span>
            <strong className="text-gray-700 tabular-nums">
              {formatHoursAsClock(hoursLoggedTotal)}
            </strong>
          </div>
          <div className="flex items-baseline gap-1.5 text-[13px] text-gray-500">
            <span>Faltantes</span>
            <strong className="text-gray-700 tabular-nums">
              {formatHoursAsClock(hoursRemainingTotal)}
            </strong>
          </div>
          <div className="flex items-baseline gap-1.5 text-[13px] text-gray-500">
            <span>Meta</span>
            <strong className="text-gray-700 tabular-nums">
              {formatHoursAsClock(hoursTargetTotal)}
            </strong>
          </div>
        </div>

        {hoursTargetTotal > 0 && (
          <EzProgressBar
            className="mb-5"
            value={(hoursLoggedTotal / hoursTargetTotal) * 100}
            showLabel
            aria-label="Horas apontadas no mês em relação à meta"
            aria-valuetext={`${formatHoursAsClock(hoursLoggedTotal)} de ${formatHoursAsClock(hoursTargetTotal)}`}
          />
        )}

        {weekDays.length === 0 ? (
          <EmptyState />
        ) : (
          <EzLineChart
            ariaLabel="Horas apontadas por dia"
            series={[
              {
                name: 'Horas apontadas',
                color: 'brand-600',
                values: weekDays.map((d) => d.loggedHours),
              },
            ]}
            xLabels={weekDays.map((d) => formatDateLabel(d.date))}
            formatValue={formatHoursAsClock}
            partialLast={weekDays[weekDays.length - 1].date === todayKey}
          />
        )}
      </TiFluxCard>
    </div>
  );
}
