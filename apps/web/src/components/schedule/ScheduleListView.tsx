// Vista Lista da Agenda (issue 672; era o `ListView` da página).
import { useMemo } from 'react';
import type { Appointment } from '../../hooks/useAppointments';
import { EzButton, EzEmptyCard } from '../ds';
import { TYPE_BG, TYPE_LABELS } from './scheduleCommon';

interface ListViewProps {
  appointments: Appointment[];
  onSelectAppointment: (appointment: Appointment) => void;
  /** Só para quem pode criar (canCreate); sem ele o estado vazio não oferece o botão. */
  onCreate?: () => void;
}

export function ScheduleListView({
  appointments,
  onSelectAppointment,
  onCreate,
}: ListViewProps) {
  const sorted = useMemo(
    () =>
      [...appointments].sort(
        (a, b) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
      ),
    [appointments],
  );

  if (sorted.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <EzEmptyCard
          title="Nenhum compromisso no período selecionado."
          action={
            onCreate ? (
              <EzButton
                size="small"
                label="Novo agendamento"
                onClick={onCreate}
              />
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
      {sorted.map((app) => {
        const start = new Date(app.startTime);
        const end = new Date(app.endTime);
        return (
          <button
            key={app.id}
            type="button"
            onClick={() => onSelectAppointment(app)}
            className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-gray-50 transition-colors"
          >
            <div
              className={`w-1.5 h-10 rounded-full shrink-0 ${TYPE_BG[app.type]}`}
            />
            <div className="min-w-[150px] text-xs text-gray-600">
              <div className="font-semibold text-gray-800">
                {start.toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: 'short',
                })}
              </div>
              <div>
                {start.toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                –{' '}
                {end.toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {app.ticket?.protocol
                  ? `#${app.ticket.protocol} - ${app.title}`
                  : app.title}
              </p>
              {app.user && (
                <p className="text-xs text-gray-500 truncate">
                  {app.user.name}
                </p>
              )}
            </div>
            <span className="text-[10px] font-semibold uppercase text-gray-400 shrink-0">
              {TYPE_LABELS[app.type]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
