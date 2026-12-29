// Barra da Agenda: anterior, próximo, Hoje, período e a troca de vista (issue 672).
import type { Dispatch, SetStateAction } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScheduleViewMode } from './scheduleCommon';

export function ScheduleCalendarToolbar({
  currentDate,
  setCurrentDate,
  viewMode,
  setViewMode,
  handleToday,
  headerPeriodTitle,
}: {
  currentDate: Date;
  setCurrentDate: Dispatch<SetStateAction<Date>>;
  viewMode: ScheduleViewMode;
  setViewMode: Dispatch<SetStateAction<ScheduleViewMode>>;
  handleToday: () => void;
  headerPeriodTitle: string;
}) {
  // Navigation handlers: step size follows the active view (day/week/month)
  const handlePrevWeek = () => {
    const next = new Date(currentDate);
    if (viewMode === 'dia') next.setDate(currentDate.getDate() - 1);
    else if (viewMode === 'mes') next.setMonth(currentDate.getMonth() - 1);
    else next.setDate(currentDate.getDate() - 7);
    setCurrentDate(next);
  };

  const handleNextWeek = () => {
    const next = new Date(currentDate);
    if (viewMode === 'dia') next.setDate(currentDate.getDate() + 1);
    else if (viewMode === 'mes') next.setMonth(currentDate.getMonth() + 1);
    else next.setDate(currentDate.getDate() + 7);
    setCurrentDate(next);
  };

  const navLabels =
    viewMode === 'dia'
      ? { prev: 'Dia anterior', next: 'Próximo dia' }
      : viewMode === 'mes'
        ? { prev: 'Mês anterior', next: 'Próximo mês' }
        : { prev: 'Semana anterior', next: 'Próxima semana' };

  return (
    <div className="flex flex-wrap items-center justify-between p-3.5 border-b border-gray-200 gap-3">
      {/* Left navigation: < > Hoje */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handlePrevWeek}
          className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors"
          aria-label={navLabels.prev}
          title={navLabels.prev}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleNextWeek}
          className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors"
          aria-label={navLabels.next}
          title={navLabels.next}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleToday}
          className="px-3 h-11 sm:h-8 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors ml-1"
        >
          Hoje
        </button>
      </div>

      {/* Center: Date Range Title (e.g. 11 – 17 de outubro de 2026) */}
      <div className="text-sm font-semibold text-gray-800">
        {headerPeriodTitle}
      </div>

      {/* Right: View switcher (Mês | Semana | Dia | Lista) */}
      <div
        role="group"
        aria-label="Vista da agenda"
        className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-gray-50 text-xs font-medium text-gray-600"
      >
        <button
          type="button"
          onClick={() => setViewMode('mes')}
          aria-pressed={viewMode === 'mes'}
          className={`px-2.5 py-1 rounded-md transition-colors ${
            viewMode === 'mes'
              ? 'bg-surface shadow-2xs text-brand-700 font-semibold'
              : 'hover:text-gray-900'
          }`}
        >
          Mês
        </button>
        <button
          type="button"
          onClick={() => setViewMode('semana')}
          aria-pressed={viewMode === 'semana'}
          className={`px-2.5 py-1 rounded-md transition-colors ${
            viewMode === 'semana'
              ? 'bg-surface border border-brand-600 text-brand-700 font-semibold shadow-2xs'
              : 'hover:text-gray-900'
          }`}
        >
          Semana
        </button>
        <button
          type="button"
          onClick={() => setViewMode('dia')}
          aria-pressed={viewMode === 'dia'}
          className={`px-2.5 py-1 rounded-md transition-colors ${
            viewMode === 'dia'
              ? 'bg-surface shadow-2xs text-brand-700 font-semibold'
              : 'hover:text-gray-900'
          }`}
        >
          Dia
        </button>
        <button
          type="button"
          onClick={() => setViewMode('lista')}
          aria-pressed={viewMode === 'lista'}
          className={`px-2.5 py-1 rounded-md transition-colors ${
            viewMode === 'lista'
              ? 'bg-surface shadow-2xs text-brand-700 font-semibold'
              : 'hover:text-gray-900'
          }`}
        >
          Lista
        </button>
      </div>
    </div>
  );
}
