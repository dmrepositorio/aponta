// Vista Mês da Agenda (issue 672; era o `MonthView` da página).
import { useMemo } from 'react';
import type { Appointment } from '../../hooks/useAppointments';
import { TYPE_BG, formatDateKey } from './scheduleCommon';

interface MonthViewProps {
  monthWeeks: Date[][];
  currentDate: Date;
  todayDateStr: string;
  appointments: Appointment[];
  onSelectDay: (day: Date) => void;
  onSelectAppointment: (appointment: Appointment) => void;
}

export function ScheduleMonthView({
  monthWeeks,
  currentDate,
  todayDateStr,
  appointments,
  onSelectDay,
  onSelectAppointment,
}: MonthViewProps) {
  const byDay = useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    appointments.forEach((app) => {
      const key = formatDateKey(new Date(app.startTime));
      if (!map[key]) map[key] = [];
      map[key].push(app);
    });
    Object.values(map).forEach((list) =>
      list.sort(
        (a, b) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
      ),
    );
    return map;
  }, [appointments]);

  const currentMonth = currentDate.getMonth();
  const WEEKDAY_LABELS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

  return (
    <div className="flex-1 overflow-y-auto p-2">
      <div className="grid grid-cols-7 border-b border-gray-200 text-center text-[11px] font-bold text-gray-500 uppercase">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="py-2">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {monthWeeks.flat().map((day) => {
          const dateStr = formatDateKey(day);
          const isToday = dateStr === todayDateStr;
          const isCurrentMonth = day.getMonth() === currentMonth;
          const dayApps = byDay[dateStr] || [];
          const visible = dayApps.slice(0, 3);
          const overflow = dayApps.length - visible.length;

          return (
            <div
              key={dateStr}
              role="group"
              aria-label={`${day.toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}, ${dayApps.length === 1 ? '1 compromisso' : `${dayApps.length} compromissos`}`}
              onClick={() => onSelectDay(day)}
              className={`min-h-[96px] border-r border-b border-gray-100 p-1.5 cursor-pointer hover:bg-gray-50 transition-colors last:border-r-0 ${
                isCurrentMonth ? 'bg-surface' : 'bg-gray-50/50'
              }`}
            >
              {/* O botão do número é o ponto de teclado da célula (evita button dentro de button);
                  o clique do mouse continua valendo na célula inteira. */}
              <button
                type="button"
                aria-label={`Abrir dia ${day.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDay(day);
                }}
                className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ez-focus ${
                  isToday
                    ? 'bg-brand-600 text-white'
                    : isCurrentMonth
                      ? 'text-gray-800'
                      : 'text-gray-400'
                }`}
              >
                {day.getDate()}
              </button>
              <div className="mt-1 space-y-0.5">
                {visible.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAppointment(app);
                    }}
                    className={`w-full truncate text-left text-xs px-1 py-0.5 min-h-6 rounded text-white ${TYPE_BG[app.type]}`}

                    title={app.title}
                  >
                    {app.title}
                  </button>
                ))}
                {overflow > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDay(day);
                    }}
                    className="block w-full text-left text-xs text-gray-600 hover:text-gray-900 px-1 min-h-6 rounded ez-focus"
                  >
                    +{overflow} mais
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
