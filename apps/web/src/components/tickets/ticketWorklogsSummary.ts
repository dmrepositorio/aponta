// Totais, autores, filtro e ordenação do histórico de apontamentos (issue 674). Era o trecho de contas do
// componente, recalculado a cada render como antes.
import { brasiliaDateString } from '../../lib/brasiliaTime';
import type { AttendanceType, Worklog } from '../../hooks/useWorklogs';
import {
  compareWorklogs,
  worklogAmount,
  type WorklogOrder,
} from './ticketWorklogOrder';

export type HistoryPeriod = { start: string; end: string };

export function summarizeWorklogs(
  worklogs: Worklog[],
  {
    period,
    filterAuthorId,
    filterAttendance,
    sortDir,
    sortField,
    expandedRows,
  }: WorklogOrder & {
    period?: HistoryPeriod;
    filterAuthorId: string;
    filterAttendance: '' | AttendanceType;

    expandedRows: Record<string, boolean>;
  },
) {
  const totalMinutes = worklogs.reduce((acc, wl) => acc + wl.minutes, 0);
  const billableMinutes = worklogs
    .filter((wl) => wl.billable)
    .reduce((acc, wl) => acc + wl.minutes, 0);
  const nonBillableMinutes = totalMinutes - billableMinutes;

  const uniqueAgentsCount = new Set(
    worklogs
      .map((wl) => wl.authorId || (wl.author as { id?: string })?.id)
      .filter(Boolean),
  ).size;

  const authorOptions = Array.from(
    new Map(
      worklogs
        .map((wl) => {
          const id = wl.authorId || wl.author?.id || '';
          return [id, wl.author?.name || 'Técnico'] as const;
        })
        .filter(([id]) => Boolean(id)),
    ).entries(),
  );

  const visibleWorklogs = worklogs
    .filter((wl) => {
      if (period?.start || period?.end) {
        // O dia civil do início segue a convenção exibida na linha, inclusive nos dados legados.
        const day =
          wl.timeConvention === 'UTC'
            ? brasiliaDateString(new Date(wl.startTime))
            : wl.startTime.slice(0, 10);
        if (
          (period.start && day < period.start) ||
          (period.end && day > period.end)
        )
          return false;
      }
      const authorId = wl.authorId || wl.author?.id || '';
      if (filterAuthorId && authorId !== filterAuthorId) return false;
      if (filterAttendance && wl.attendanceType !== filterAttendance)
        return false;
      return true;
    })
    .sort((a, b) => compareWorklogs(a, b, { sortField, sortDir }));

  const visibleTotalMinutes = visibleWorklogs.reduce(
    (acc, wl) => acc + wl.minutes,
    0,
  );
  const visibleTotalValue = visibleWorklogs.some(
    (wl) => wl.valueCents == null && wl.value == null,
  )
    ? null
    : visibleWorklogs.reduce((acc, wl) => acc + (worklogAmount(wl) ?? 0), 0);
  const allRowsExpanded =
    visibleWorklogs.length > 0 &&
    visibleWorklogs.every((wl) => Boolean(expandedRows[wl.id]));

  return {
    totalMinutes,
    billableMinutes,
    nonBillableMinutes,
    uniqueAgentsCount,
    authorOptions,
    visibleWorklogs,
    visibleTotalMinutes,
    visibleTotalValue,
    allRowsExpanded,
  };
}
