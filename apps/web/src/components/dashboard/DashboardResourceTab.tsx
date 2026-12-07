// Aba Recurso do Painel: compromissos meus e de todos, com as avaliações (issue 670).
import { Briefcase, Calendar } from 'lucide-react';
import { ICON, KpiRow, RatingCard, TiFluxCard } from './DashboardCards';
import type { DashboardPanelProps, DashboardSummary } from './dashboardCommon';

export function DashboardResourceTab({
  summary,
  panelProps,
}: {
  summary: DashboardSummary;
  panelProps: DashboardPanelProps;
}) {
  return (
    <div className="flex flex-col md:flex-row gap-5" {...panelProps('recurso')}>
      <div className="flex flex-col gap-5 md:flex-1 min-w-0">
        <TiFluxCard title="Meus compromissos">
          <KpiRow
            items={[
              {
                label: 'Todos',
                value: summary.myAppointments?.total ?? 0,
                icon: <Calendar className={ICON} />,
                colorClass: 'text-brand-600',
              },
              {
                label: 'Hoje',
                value: summary.myAppointments?.today ?? 0,
                icon: <Calendar className={ICON} />,
                colorClass: 'text-yellow-800',
              },
              {
                label: 'Semana',
                value: summary.myAppointments?.week ?? 0,
                icon: <Calendar className={ICON} />,
                colorClass: 'text-gray-500',
              },
              {
                label: 'Mês',
                value: summary.myAppointments?.month ?? 0,
                icon: <Calendar className={ICON} />,
                colorClass: 'text-gray-500',
              },
            ]}
          />
        </TiFluxCard>

        <RatingCard
          title="Avaliação geral de tickets (30 dias)"
          rating={summary.csatGeneral30d}
        />
      </div>

      <div className="flex flex-col gap-5 md:flex-1 min-w-0">
        <TiFluxCard title="Todos os compromissos">
          <KpiRow
            items={[
              {
                label: 'Todos',
                value: summary.allAppointments?.total ?? 0,
                icon: <Briefcase className={ICON} />,
                colorClass: 'text-brand-600',
              },
              {
                label: 'Hoje',
                value: summary.allAppointments?.today ?? 0,
                icon: <Briefcase className={ICON} />,
                colorClass: 'text-yellow-800',
              },
              {
                label: 'Semana',
                value: summary.allAppointments?.week ?? 0,
                icon: <Briefcase className={ICON} />,
                colorClass: 'text-gray-500',
              },
              {
                label: 'Mês',
                value: summary.allAppointments?.month ?? 0,
                icon: <Briefcase className={ICON} />,
                colorClass: 'text-gray-500',
              },
            ]}
          />
        </TiFluxCard>

        <RatingCard
          title="Avaliação dos meus tickets (30 dias)"
          rating={summary.csatMine30d}
        />
      </div>
    </div>
  );
}
