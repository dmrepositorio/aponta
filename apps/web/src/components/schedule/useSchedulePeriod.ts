// Semana, grade do mês, dias visíveis, intervalo da consulta e título do período da Agenda (issue 672).
// Saiu da página no mesmo ponto da ordem dos hooks.
import { useMemo } from 'react';
import type { ScheduleViewMode } from './scheduleCommon';

export function useSchedulePeriod(
  currentDate: Date,
  viewMode: ScheduleViewMode,
) {
  // Compute week start (Sunday = DOM) and end (Saturday = SÁB) of currentDate's week
  const { weekDays, weekStartISO, weekEndISO } = useMemo(() => {
    const d = new Date(currentDate);
    const dayOfWeek = d.getDay(); // 0 is Sunday, 1 is Monday...
    const sunday = new Date(d);
    sunday.setDate(d.getDate() - dayOfWeek);
    sunday.setHours(0, 0, 0, 0);

    const saturday = new Date(sunday);
    saturday.setDate(sunday.getDate() + 6);
    saturday.setHours(23, 59, 59, 999);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(sunday);
      dayDate.setDate(sunday.getDate() + i);
      days.push(dayDate);
    }

    return {
      weekDays: days,
      weekStartISO: sunday.toISOString(),
      weekEndISO: saturday.toISOString(),
    };
  }, [currentDate]);

  // Month grid: 6 weeks (42 days) padded so the calendar always starts on
  // a Sunday and ends on a Saturday, covering the full visible range.
  const { monthWeeks, monthGridStartISO, monthGridEndISO, monthLabel } =
    useMemo(() => {
      const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const firstWeekday = d.getDay();
      const gridStart = new Date(d);
      gridStart.setDate(d.getDate() - firstWeekday);
      gridStart.setHours(0, 0, 0, 0);

      const allDays: Date[] = [];
      for (let i = 0; i < 42; i++) {
        const dayDate = new Date(gridStart);
        dayDate.setDate(gridStart.getDate() + i);
        allDays.push(dayDate);
      }

      const weeks: Date[][] = [];
      for (let i = 0; i < allDays.length; i += 7) {
        weeks.push(allDays.slice(i, i + 7));
      }

      const gridEnd = new Date(allDays[allDays.length - 1]);
      gridEnd.setHours(23, 59, 59, 999);

      return {
        monthWeeks: weeks,
        monthGridStartISO: gridStart.toISOString(),
        monthGridEndISO: gridEnd.toISOString(),
        monthLabel: currentDate.toLocaleDateString('pt-BR', {
          month: 'long',
          year: 'numeric',
        }),
      };
    }, [currentDate]);

  // Days actually rendered by the time-grid (Semana shows the week, Dia shows just one column)
  const visibleDays = useMemo(() => {
    if (viewMode === 'dia') {
      const d = new Date(currentDate);
      d.setHours(0, 0, 0, 0);
      return [d];
    }
    return weekDays;
  }, [viewMode, currentDate, weekDays]);

  const visibleRange = useMemo(() => {
    if (viewMode === 'dia') {
      const start = new Date(currentDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(currentDate);
      end.setHours(23, 59, 59, 999);
      return { startISO: start.toISOString(), endISO: end.toISOString() };
    }
    if (viewMode === 'mes') {
      return { startISO: monthGridStartISO, endISO: monthGridEndISO };
    }
    // 'semana' and 'lista' both work off the current week's range
    return { startISO: weekStartISO, endISO: weekEndISO };
  }, [
    viewMode,
    currentDate,
    weekStartISO,
    weekEndISO,
    monthGridStartISO,
    monthGridEndISO,
  ]);

  const headerPeriodTitle = useMemo(() => {
    if (viewMode === 'dia') {
      const label = currentDate.toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
      return label.charAt(0).toUpperCase() + label.slice(1);
    }
    if (viewMode === 'mes') {
      return monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
    }
    const sunday = weekDays[0];
    const saturday = weekDays[6];
    const monthName = saturday.toLocaleDateString('pt-BR', { month: 'long' });
    return `${sunday.getDate()} – ${saturday.getDate()} de ${monthName} de ${saturday.getFullYear()}`;
  }, [viewMode, currentDate, weekDays, monthLabel]);

  return { monthWeeks, visibleDays, visibleRange, headerPeriodTitle };
}
